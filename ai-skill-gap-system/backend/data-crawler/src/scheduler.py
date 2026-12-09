"""
Scheduler – Điều phối lịch cào dữ liệu tự động (V11 F11-02)
Hỗ trợ chế độ `--once` (hoặc WORKER_RUN_MODE=once) có khóa dùng chung HEAVY_JOB_LOCK_FILE
và SIGTERM graceful shutdown để chạy an toàn theo lịch trình trên PC & VPS 2 GB.
"""
from __future__ import annotations

import argparse
import contextlib
import logging
import os
import signal
import time

import requests
import schedule

from cleaner import DataCleaner
from crawler import JobCrawler

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [CRAWLER] %(levelname)s %(message)s",
)
log = logging.getLogger(__name__)

API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000")
CRAWL_INTERVAL = int(os.getenv("CRAWL_INTERVAL_HOURS", "6"))
INGEST_TOKEN = os.getenv("CRAWLER_RECRUITMENT_INGEST_TOKEN")

_STOP_REQUESTED = False


def _handle_stop(signum, _frame):
    global _STOP_REQUESTED
    log.info("Nhận tín hiệu dừng (%s), sẽ thoát an toàn...", signum)
    _STOP_REQUESTED = True


@contextlib.contextmanager
def _shared_heavy_lock():
    lock_path = os.getenv("HEAVY_JOB_LOCK_FILE", "").strip()
    if not lock_path:
        yield
        return
    parent = os.path.dirname(os.path.abspath(lock_path))
    if parent and not os.path.exists(parent):
        os.makedirs(parent, exist_ok=True)
    try:
        fh = open(lock_path, "r+", encoding="utf-8")
    except FileNotFoundError:
        fh = open(lock_path, "a+", encoding="utf-8")
    try:
        os.chmod(lock_path, 0o664)
    except OSError:
        pass
    try:
        if os.name == "posix":
            import fcntl
            fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        else:
            import msvcrt
            fh.seek(0)
            if os.path.getsize(lock_path) == 0:
                fh.write("0")
                fh.flush()
            fh.seek(0)
            msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError as exc:
        fh.close()
        raise BlockingIOError(f"Shared heavy-job lock busy at {lock_path}") from exc
    try:
        yield
    finally:
        try:
            if os.name == "posix":
                import fcntl
                fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
            else:
                import msvcrt
                fh.seek(0)
                msvcrt.locking(fh.fileno(), msvcrt.LK_UNLCK, 1)
        except OSError:
            pass
        finally:
            try:
                fh.close()
            except OSError:
                pass


def send_to_api(jobs: list) -> int:
    """Gửi danh sách jobs lên Core API, trả về số job đã lưu."""
    saved = 0
    for job in jobs:
        if _STOP_REQUESTED:
            break
        try:
            resp = requests.post(
                f"{API_BASE_URL}/api/jobs/crawler-ingest",
                headers={"X-Crawler-Ingest-Token": INGEST_TOKEN},
                json=job,
                timeout=15,
                allow_redirects=False,
            )
            if resp.status_code in (200, 201):
                saved += 1
            elif resp.status_code == 409:
                log.debug("Duplicate skipped: %s", job.get("title"))
            elif resp.status_code in (401, 403, 404):
                log.error("Kênh nhập tin Recruitment không khả dụng (HTTP %s)", resp.status_code)
                break
            else:
                log.warning("Recruitment từ chối tin (HTTP %s)", resp.status_code)
        except Exception as e:
            log.warning("Không gửi được job lên API: %s", e)
    return saved


def run_crawl() -> dict:
    """Một chu kỳ crawl đầy đủ (bounded, có khóa dùng chung)."""
    if not INGEST_TOKEN:
        log.warning("Chưa cấu hình định danh cho crawler Recruitment. Bỏ qua chu kỳ.")
        return {"skipped": True, "saved": 0}
    with _shared_heavy_lock():
        log.info("Bắt đầu chu kỳ cào dữ liệu (API=%s)", API_BASE_URL)
        crawler = JobCrawler(api_url=API_BASE_URL)
        cleaner = DataCleaner()

        raw_jobs = crawler.crawl_all()
        clean_jobs, dup_count = cleaner.clean_and_deduplicate(raw_jobs)
        saved = send_to_api(clean_jobs)
        log.info("Hoàn tất chu kỳ cào: raw=%d, clean=%d, dup=%d, saved=%d", len(raw_jobs), len(clean_jobs), dup_count, saved)
        return {"skipped": False, "raw": len(raw_jobs), "clean": len(clean_jobs), "dup": dup_count, "saved": saved}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Kynang Data Crawler Scheduler")
    parser.add_argument("--once", action="store_true", help="Run one bounded crawl cycle and exit")
    parser.add_argument("--daemon", action="store_true", help="Run periodic schedule loop")
    args = parser.parse_args(argv)

    env_mode = os.getenv("WORKER_RUN_MODE", "daemon").strip().lower()
    run_once = args.once or (not args.daemon and env_mode == "once")

    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)

    log.info("Data Crawler khởi động (API=%s, mode=%s, interval=%dh)", API_BASE_URL, "once" if run_once else "daemon", CRAWL_INTERVAL)
    if run_once:
        try:
            run_crawl()
            return 0
        except BlockingIOError as exc:
            log.warning("Bỏ qua chu kỳ cào vì khóa tác vụ nặng đang bận: %s", exc)
            return 75
        except Exception as exc:
            log.exception("Data Crawler --once failed: %s", exc)
            return 1

    run_crawl()
    schedule.every(CRAWL_INTERVAL).hours.do(run_crawl)
    while not _STOP_REQUESTED:
        schedule.run_pending()
        time.sleep(5)
    log.info("Data Crawler đã dừng an toàn.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
