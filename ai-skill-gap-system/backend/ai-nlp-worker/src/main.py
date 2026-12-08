"""
AI NLP Worker – Main Entry Point
Chạy chu kỳ tính toán & đồng bộ Skill Gap theo lịch trình an toàn, hỗ trợ SIGTERM graceful shutdown.
Lưu ý: Phân loại kỹ năng theo 3NF Lakehouse nằm ở Core API (`grounded_skill_extraction.py`).
Worker này chỉ đảm nhiệm trích xuất sơ bộ trên các job chưa gắn cờ và cập nhật Gap Metrics qua service token.
"""
from __future__ import annotations

import logging
import os
import signal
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


def run_analysis() -> dict:
    """Pipeline đầy đủ: Trích xuất -> Phân loại -> Cập nhật gap (có kiểm tra HTTP status thực)."""
    log.info("Bắt đầu chu kỳ phân tích AI NLP Worker...")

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


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)

    log.info("AI NLP Worker khởi động (API=%s, interval=%dh)", API_BASE_URL, RUN_INTERVAL_HOURS)
    run_analysis()
    schedule.every(RUN_INTERVAL_HOURS).hours.do(run_analysis)

    while not _STOP_REQUESTED:
        schedule.run_pending()
        time.sleep(5)
    log.info("AI NLP Worker đã dừng an toàn.")
