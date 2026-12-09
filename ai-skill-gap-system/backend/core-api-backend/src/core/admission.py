"""
Global Heavy-Job Admission Controller (V6-03).
Bounds concurrent heavy CPU/RAM tasks (CV OCR, PDF parsing, cloud/local CV analysis)
so interactive web/API requests stay responsive on a 2 GB RAM Cloud VPS.
Supports optional cross-container coordination via a shared lockfile path
(`HEAVY_JOB_LOCK_FILE`) mounted on a shared tmpfs/volume.
"""
from __future__ import annotations

import os
import threading
import time
from contextlib import contextmanager
from typing import Dict, Iterator, Optional

from fastapi import HTTPException


class HeavyJobAdmission:
    def __init__(self, max_concurrent: int = 1, retry_after_seconds: int = 10) -> None:
        self._max_concurrent = max(1, int(max_concurrent))
        self._retry_after = max(1, int(retry_after_seconds))
        self._sem = threading.BoundedSemaphore(self._max_concurrent)
        self._lock = threading.Lock()
        self._active: int = 0
        self._rejected: int = 0
        self._completed: int = 0
        self._active_by_type: Dict[str, int] = {}

    def _try_acquire_file_lock(self, lock_path: str):
        """Best-effort non-blocking cross-process advisory lock when shared lockfile is configured."""
        if not lock_path:
            return None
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
                if fh.tell() == 0 and os.path.getsize(lock_path) == 0:
                    fh.write("0")
                    fh.flush()
                fh.seek(0)
                msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
            return fh
        except OSError:
            try:
                fh.close()
            except OSError:
                pass
            raise BlockingIOError("Shared heavy-job lock is currently held by another worker/process.")

    def _release_file_lock(self, fh) -> None:
        if fh is None:
            return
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

    @contextmanager
    def guard(self, job_type: str = "cv_ocr", timeout_s: float = 0.0) -> Iterator[Dict[str, object]]:
        if timeout_s > 0:
            acquired = self._sem.acquire(blocking=True, timeout=timeout_s)
        else:
            acquired = self._sem.acquire(blocking=False)
        if not acquired:
            with self._lock:
                self._rejected += 1
            raise HTTPException(
                status_code=503,
                detail="Hệ thống đang xử lý một tác vụ phân tích/OCR nặng khác. Vui lòng thử lại sau vài giây.",
                headers={"Retry-After": str(self._retry_after)},
            )

        lock_path = os.getenv("HEAVY_JOB_LOCK_FILE", "").strip()
        fh = None
        if lock_path:
            try:
                fh = self._try_acquire_file_lock(lock_path)
            except BlockingIOError:
                self._sem.release()
                with self._lock:
                    self._rejected += 1
                raise HTTPException(
                    status_code=503,
                    detail="Tác vụ nền (crawler/NLP/backup) đang giữ tài nguyên hệ thống. Vui lòng thử lại sau.",
                    headers={"Retry-After": str(self._retry_after)},
                )
            except OSError:
                # V8-04: Always release semaphore on PermissionError / FileNotFoundError / ENOSPC
                # so the admission controller can NEVER deadlock.
                self._sem.release()
                with self._lock:
                    self._rejected += 1
                raise HTTPException(
                    status_code=503,
                    detail="Khóa điều phối tác vụ nặng tạm thời không khả dụng. Vui lòng thử lại sau.",
                    headers={"Retry-After": str(self._retry_after)},
                )

        started_at = time.monotonic()
        with self._lock:
            self._active += 1
            self._active_by_type[job_type] = self._active_by_type.get(job_type, 0) + 1
        try:
            yield {"job_type": job_type, "started_at": started_at}
        finally:
            self._release_file_lock(fh)
            with self._lock:
                self._active = max(0, self._active - 1)
                self._active_by_type[job_type] = max(0, self._active_by_type.get(job_type, 1) - 1)
                self._completed += 1
            self._sem.release()

    def snapshot(self) -> Dict[str, object]:
        with self._lock:
            return {
                "max_concurrent": self._max_concurrent,
                "active": self._active,
                "rejected_total": self._rejected,
                "completed_total": self._completed,
                "active_by_type": dict(self._active_by_type),
            }


heavy_job_admission = HeavyJobAdmission(
    max_concurrent=int(os.getenv("MAX_CONCURRENT_HEAVY_JOBS", "1")),
    retry_after_seconds=int(os.getenv("HEAVY_JOB_RETRY_AFTER", "10")),
)
