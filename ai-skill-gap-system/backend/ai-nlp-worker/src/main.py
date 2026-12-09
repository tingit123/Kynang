"""
AI NLP Worker – Main Entry Point (V11 F11-02)
Supports bounded `--once` mode (or WORKER_RUN_MODE=once) with shared HEAVY_JOB_LOCK_FILE
coordination so 2 GB VPS / PC one-shot profiles execute one bounded cycle and exit cleanly.
"""
from __future__ import annotations

import argparse
import contextlib
import logging
import os
import signal
import sys
import time

import schedule

from classifier import SkillClassifier
from extractor import SkillExtractor
from gap_analyzer import GapAnalyzer

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [NLP-WORKER] %(levelname)s %(message)s",
)
log = logging.getLogger(__name__)

API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000")
AI_WORKER_API_TOKEN = os.getenv("AI_WORKER_API_TOKEN", "").strip()
RUN_INTERVAL_HOURS = int(os.getenv("AI_WORKER_INTERVAL_HOURS", "2"))

_STOP_REQUESTED = False


def _handle_stop(signum, _frame):
    global _STOP_REQUESTED
    log.info("Nhận tín hiệu dừng (%s), sẽ thoát an toàn sau chu kỳ hiện tại...", signum)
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


def run_analysis() -> dict:
    """Pipeline đầy đủ: Trích xuất -> Phân loại -> Cập nhật gap (có kiểm tra HTTP status thực)."""
    log.info("Bắt đầu chu kỳ phân tích AI NLP Worker...")
    with _shared_heavy_lock():
        extractor = SkillExtractor(api_url=API_BASE_URL)
        classifier = SkillClassifier()
        analyzer = GapAnalyzer(api_url=API_BASE_URL, worker_token=AI_WORKER_API_TOKEN)

        jobs = extractor.fetch_unclassified_jobs()
        log.info("Tìm thấy %d tin chưa phân tích ở tầng Legacy JobPosting", len(jobs))

        extracted_jobs = 0
        for job in jobs:
            if _STOP_REQUESTED:
                break
            skills = extractor.extract_skills(job.get("description", ""))
            classified = classifier.classify(skills, job.get("industry", "IT"))
            extracted_jobs += 1
            log.debug("Job #%s: extracted=%d classified=%s", job.get("id"), len(skills), classified)

        gap_summary = analyzer.calculate_and_update_gap()
        log.info(
            "Hoàn tất chu kỳ AI NLP Worker: jobs_scanned=%d, gap_updated=%d, gap_failed=%d, gap_skipped=%d",
            extracted_jobs,
            gap_summary["updated"],
            gap_summary["failed"],
            gap_summary["skipped"],
        )
        return {"jobs_scanned": extracted_jobs, **gap_summary}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Kynang AI NLP Worker")
    parser.add_argument("--once", action="store_true", help="Run one bounded cycle and exit")
    parser.add_argument("--daemon", action="store_true", help="Run periodic schedule loop")
    args = parser.parse_args(argv)

    env_mode = os.getenv("WORKER_RUN_MODE", "daemon").strip().lower()
    run_once = args.once or (not args.daemon and env_mode == "once")

    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)

    log.info(
        "AI NLP Worker khởi động (API=%s, mode=%s, interval=%dh)",
        API_BASE_URL,
        "once" if run_once else "daemon",
        RUN_INTERVAL_HOURS,
    )
    if run_once:
        try:
            summary = run_analysis()
            if summary.get("failed", 0) > 0:
                log.error("AI NLP Worker cycle had %d failed updates.", summary["failed"])
                return 1
            return 0
        except BlockingIOError as exc:
            log.warning("Skipping cycle because shared heavy lock is held: %s", exc)
            return 75
        except Exception as exc:
            log.exception("AI NLP Worker --once failed: %s", exc)
            return 1

    run_analysis()
    schedule.every(RUN_INTERVAL_HOURS).hours.do(run_analysis)

    while not _STOP_REQUESTED:
        schedule.run_pending()
        time.sleep(5)
    log.info("AI NLP Worker đã dừng an toàn.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
