"""
One-shot Production Database Migration Runner (G07, V2 Section 06).
- Acquires MySQL advisory lock (`GET_LOCK`) to prevent concurrent migration races.
- Records schema revision in `schema_migration_history` (idempotent).
- NEVER auto-seeds default admin accounts or demo data.
"""
from __future__ import annotations

import logging
import sys
from sqlalchemy import text

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [DB-MIGRATE] %(levelname)s %(message)s",
)
log = logging.getLogger("db_migrate")

MIGRATION_VERSION = "20261209_v12_jobs_canonical_identity"
LOCK_NAME = "kynang_schema_migration_lock"


def _record_migration_history(engine) -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS schema_migration_history (
                    version VARCHAR(64) PRIMARY KEY,
                    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
        )
        exists = conn.execute(
            text("SELECT COUNT(*) FROM schema_migration_history WHERE version = :v"),
            {"v": MIGRATION_VERSION},
        ).scalar()
        if not exists:
            conn.execute(
                text("INSERT INTO schema_migration_history (version) VALUES (:v)"),
                {"v": MIGRATION_VERSION},
            )


def main() -> int:
    from src.database import engine
    from src.main import wait_for_db_and_init

    is_mysql = engine.dialect.name == "mysql"
    lock_conn = None
    try:
        if is_mysql:
            lock_conn = engine.connect()
            acquired = lock_conn.execute(
                text("SELECT GET_LOCK(:name, 30)"), {"name": LOCK_NAME}
            ).scalar()
            if acquired != 1:
                log.error("Không thể giành khóa migration '%s' sau 30s (đang có tiến trình khác chạy).", LOCK_NAME)
                return 1
            log.info("Đã giành khóa migration '%s'.", LOCK_NAME)

        log.info("Bắt đầu chạy one-shot DB migration %s (không seed admin mặc định)...", MIGRATION_VERSION)
        wait_for_db_and_init(max_retries=20, delay=3)
        _record_migration_history(engine)
        log.info("Hoàn tất one-shot DB migration %s thành công.", MIGRATION_VERSION)
        return 0
    finally:
        if lock_conn is not None:
            try:
                lock_conn.execute(text("SELECT RELEASE_LOCK(:name)"), {"name": LOCK_NAME})
            except Exception:
                pass
            lock_conn.close()


if __name__ == "__main__":
    sys.exit(main())
