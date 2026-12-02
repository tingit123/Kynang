"""Safe, non-destructive helper for upgrading an existing Docker MySQL volume.

Safety guarantees:
- NEVER drops `skillgap_db` or removes volumes.
- Imports `database/init_docker/01_skill_intelligence.sql.gz` ONLY when the
  `skill_intelligence` schema does NOT exist at all (`SCHEMATA` count == 0).
- If `skill_intelligence` already exists, NEVER overwrites/imports over it:
  instead validates sentinel base tables and views. If the existing schema is
  incomplete/partial (missing any sentinel table/view), exits with code 2 and
  refuses to modify it.

Usage (from `ai-skill-gap-system/`):
    python database/upgrade_existing_volume.py
    python database/upgrade_existing_volume.py --project my_compose_project
    python database/upgrade_existing_volume.py --dry-run
"""
import argparse
import gzip
import os
import subprocess
import sys
from pathlib import Path

SENTINEL_BASE_TABLES = frozenset(
    {
        "companies",
        "cvs_raw",
        "industries",
        "job_skills",
        "jobs",
        "jobs_raw",
        "positions",
        "provinces",
        "reporting_datasets",
        "skills",
        "worker_skills",
        "workers",
    }
)

SENTINEL_VIEWS = frozenset(
    {
        "v_job_skills_by_source",
        "v_position_skill_demand",
        "v_position_skill_hierarchy",
        "v_rank_skills_by_industry",
        "v_rank_soft_skills_overall",
        "v_skill_metrics_by_industry",
        "v_skill_metrics_overall",
    }
)


def _compose_cmd(project: str | None) -> list[str]:
    cmd = ["docker", "compose"]
    if project:
        cmd.extend(["-p", project])
    return cmd


def _run(cmd: list[str], *, input_bytes: bytes | None = None, capture: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        input=input_bytes,
        capture_output=capture,
        check=False,
    )


def _query_lines(mysql_base: list[str], sql: str) -> tuple[int, list[str], str]:
    res = _run(mysql_base + ["-N", "-B", "-e", sql])
    stdout = res.stdout.decode("utf-8", errors="replace")
    stderr = res.stderr.decode("utf-8", errors="replace")
    lines = [ln.strip() for ln in stdout.splitlines() if ln.strip()]
    return res.returncode, lines, stderr


def _inspect_schema(mysql_base: list[str]) -> tuple[bool, set[str], set[str]]:
    rc, lines, err = _query_lines(
        mysql_base,
        "SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = 'skill_intelligence';",
    )
    if rc != 0:
        raise RuntimeError(f"Could not query mysql-db container: {err.strip()}")
    exists = int(lines[-1]) > 0 if lines else False
    if not exists:
        return False, set(), set()

    rc_t, base_lines, err_t = _query_lines(
        mysql_base,
        "SELECT TABLE_NAME FROM information_schema.TABLES "
        "WHERE TABLE_SCHEMA = 'skill_intelligence' AND TABLE_TYPE = 'BASE TABLE';",
    )
    if rc_t != 0:
        raise RuntimeError(f"Could not list base tables: {err_t.strip()}")

    rc_v, view_lines, err_v = _query_lines(
        mysql_base,
        "SELECT TABLE_NAME FROM information_schema.TABLES "
        "WHERE TABLE_SCHEMA = 'skill_intelligence' AND TABLE_TYPE = 'VIEW';",
    )
    if rc_v != 0:
        raise RuntimeError(f"Could not list views: {err_v.strip()}")

    return True, set(base_lines), set(view_lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Upgrade existing MySQL volume without losing skillgap_db data.")
    parser.add_argument("--project", default=None, help="Optional Docker Compose project name (-p).")
    parser.add_argument("--root-password", default=os.getenv("MYSQL_ROOT_PASSWORD", "rootpassword"))
    parser.add_argument("--app-user", default=os.getenv("MYSQL_USER", "skillgap_user"))
    parser.add_argument("--dry-run", action="store_true", help="Inspect only; do not import or grant.")
    args = parser.parse_args()

    base_dir = Path(__file__).resolve().parent
    dump_path = base_dir / "init_docker" / "01_skill_intelligence.sql.gz"
    if not dump_path.exists():
        print(f"ERROR: Missing snapshot file: {dump_path}", file=sys.stderr)
        return 1

    compose = _compose_cmd(args.project)
    mysql_base = compose + ["exec", "-T", "mysql-db", "mysql", "-u", "root", f"-p{args.root_password}"]

    try:
        schema_exists, base_tables, views = _inspect_schema(mysql_base)
    except RuntimeError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if schema_exists:
        missing_tables = sorted(SENTINEL_BASE_TABLES - base_tables)
        missing_views = sorted(SENTINEL_VIEWS - views)
        print(
            f"[check] Schema `skill_intelligence` already exists: "
            f"{len(base_tables)} base tables, {len(views)} views."
        )
        if missing_tables or missing_views:
            print(
                "REFUSED: Schema `skill_intelligence` already exists but is incomplete/partial. "
                "Will NOT import over an existing schema to protect existing data.",
                file=sys.stderr,
            )
            if missing_tables:
                print(f"  Missing sentinel base tables: {', '.join(missing_tables)}", file=sys.stderr)
            if missing_views:
                print(f"  Missing sentinel views: {', '.join(missing_views)}", file=sys.stderr)
            print(
                "  Inspect/back up `skill_intelligence` manually before dropping or restoring it.",
                file=sys.stderr,
            )
            return 2
        print("[ok] All sentinel base tables and views are present; `skillgap_db` and `skill_intelligence` data untouched.")
    else:
        print("[check] Schema `skill_intelligence` does not exist yet.")
        if args.dry_run:
            print(f"[dry-run] Would import {dump_path.name} into new `skill_intelligence` schema (skillgap_db untouched).")
        else:
            print(f"[import] Loading {dump_path.name} into new `skill_intelligence` schema (skillgap_db untouched)...")
            with gzip.open(dump_path, "rb") as gz:
                sql_bytes = gz.read()
            imp = _run(mysql_base, input_bytes=sql_bytes)
            if imp.returncode != 0:
                print("ERROR: Failed to import 01_skill_intelligence.sql.gz", file=sys.stderr)
                print(imp.stderr.decode("utf-8", errors="replace"), file=sys.stderr)
                return imp.returncode

            _, post_tables, post_views = _inspect_schema(mysql_base)
            missing_t = sorted(SENTINEL_BASE_TABLES - post_tables)
            missing_v = sorted(SENTINEL_VIEWS - post_views)
            if missing_t or missing_v:
                print(
                    f"ERROR: Post-import sentinel check failed (missing tables={missing_t}, views={missing_v}).",
                    file=sys.stderr,
                )
                return 2
            print(
                f"[ok] Imported {dump_path.name} successfully "
                f"({len(post_tables)} base tables, {len(post_views)} views verified)."
            )

    grant_sql = (
        f"GRANT ALL PRIVILEGES ON `skill_intelligence`.* TO '{args.app_user}'@'%'; "
        "FLUSH PRIVILEGES;"
    )
    if args.dry_run:
        print(f"[dry-run] Would run: {grant_sql}")
    else:
        gr = _run(mysql_base + ["-e", grant_sql])
        if gr.returncode != 0:
            print("ERROR: Failed to grant privileges on skill_intelligence", file=sys.stderr)
            print(gr.stderr.decode("utf-8", errors="replace"), file=sys.stderr)
            return gr.returncode
        print(f"[ok] Verified GRANT ALL ON skill_intelligence.* for '{args.app_user}'@'%'.")

    print("\nNext step to apply updated Compose env/mounts while keeping existing volume data:")
    print("  docker compose up -d --force-recreate")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
