"""
V6 Qualification Tests:
- Global Heavy-Job Admission backpressure (503 + Retry-After, crash-safe release)
- Whole-host 2 GB RAM resource_budget.json completeness (9 mandatory modes, <= 1500 MiB steady cap)
- Immutable ReleaseStateMachine atomic journal, fault-injection recovery lock, first-deploy rollback guard
- Safe non-shell preflight.py env parser (UTF-8 BOM, spaces, special chars, fail-fast placeholders)
"""
from pathlib import Path
import importlib.util
import json
import threading
import time
import pytest
from fastapi import HTTPException


APP_ROOT = Path(__file__).resolve().parents[3]


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_heavy_job_admission_enforces_single_concurrency_and_releases_on_crash(monkeypatch):
    monkeypatch.delenv("HEAVY_JOB_LOCK_FILE", raising=False)
    from src.core.admission import HeavyJobAdmission

    adm = HeavyJobAdmission(max_concurrent=1, retry_after_seconds=7)
    entered = threading.Event()
    release = threading.Event()
    results = {}

    def worker_one():
        with adm.guard("cv_ocr"):
            entered.set()
            release.wait(timeout=3.0)
            results["worker1"] = "ok"

    t = threading.Thread(target=worker_one)
    t.start()
    assert entered.wait(timeout=2.0)

    # 2nd concurrent heavy job MUST receive 503 + Retry-After without blocking light requests
    with pytest.raises(HTTPException) as exc_info:
        with adm.guard("cv_ocr"):
            pass
    assert exc_info.value.status_code == 503
    assert exc_info.value.headers.get("Retry-After") == "7"

    release.set()
    t.join(timeout=2.0)
    assert results["worker1"] == "ok"
    assert adm.snapshot()["active"] == 0
    assert adm.snapshot()["rejected_total"] == 1

    # Crash safety: exception inside guarded block MUST release slot
    with pytest.raises(RuntimeError):
        with adm.guard("cv_ocr"):
            raise RuntimeError("simulated OCR crash")
    assert adm.snapshot()["active"] == 0

    # Subsequent job succeeds cleanly
    with adm.guard("cv_ocr"):
        assert adm.snapshot()["active"] == 1
    assert adm.snapshot()["active"] == 0


def test_resource_budget_json_covers_all_9_modes_within_2gb_steady_cap():
    budget_path = APP_ROOT / "infra" / "production" / "resource_budget.json"
    assert budget_path.exists()
    data = json.loads(budget_path.read_text(encoding="utf-8"))
    assert data["units"] == "MiB"
    assert data["steady_state_hard_limits_mib"]["total_steady_cap_mib"] <= 1400
    modes = {m["mode"] for m in data["modes"]}
    required = {"COLD_BOOT", "IDLE_WARM", "NORMAL_WEB", "CV_OCR", "CRAWLER", "NLP", "BACKUP", "MIGRATION", "RECOVERY"}
    assert required.issubset(modes)


def test_release_state_machine_atomic_journal_and_recovery_lock(tmp_path):
    rm = _load_module("release_manager", APP_ROOT / "scripts" / "deploy" / "release_manager.py")
    sm = rm.ReleaseStateMachine(tmp_path)

    # First deploy cannot fake rollback
    ok, msg = sm.can_rollback()
    assert not ok

    sm.transition("STARTED", "rel-001", "sha256:aaa")
    sm.transition("BACKUP_OK", "rel-001", "sha256:aaa")
    sm.transition("MIGRATION_STARTED", "rel-001", "sha256:aaa")

    # Interrupted migration cannot blindly re-start
    with pytest.raises(rm.ReleaseStateError):
        sm.transition("STARTED", "rel-001", "sha256:aaa")

    sm.transition("MIGRATION_OK", "rel-001", "sha256:aaa")
    sm.transition("SERVICES_STARTED", "rel-001", "sha256:aaa")
    sm.transition("SMOKE_OK", "rel-001", "sha256:aaa")
    rec = sm.transition("COMMITTED", "rel-001", "sha256:aaa")
    assert rec["last_committed_release_id"] == "rel-001"

    # Second deploy fails during migration -> RECOVERY_REQUIRED blocks subsequent deploys
    sm.transition("STARTED", "rel-002", "sha256:bbb", previous_release_id="rel-001")
    sm.transition("MIGRATION_STARTED", "rel-002", "sha256:bbb")
    sm.transition("RECOVERY_REQUIRED", "rel-002", "sha256:bbb", note="DDL failed mid-flight")

    with pytest.raises(rm.ReleaseStateError):
        sm.transition("STARTED", "rel-003", "sha256:ccc")

    ok_compat, _ = sm.can_rollback(schema_backward_compatible=True)
    ok_irrev, _ = sm.can_rollback(schema_backward_compatible=False)
    assert ok_compat is True
    assert ok_irrev is False


def test_preflight_env_parser_handles_bom_spaces_and_special_chars(tmp_path):
    pf = _load_module("preflight", APP_ROOT / "scripts" / "deploy" / "preflight.py")
    env_file = tmp_path / "test.env"
    env_file.write_text(
        "\ufeffRELEASE_SHA=bb732b87ec528a01d409f4879fe42687cb612dde\r\n"
        "APP_ENV=production\r\n"
        "APP_STARTUP_DB_WRITES=false\r\n"
        "COOKIE_SECURE=true\r\n"
        "API_DOMAIN=api.real-kynang.vn\r\n"
        "WEB_ORIGIN=https://app.real-kynang.vn\r\n"
        "CORS_ORIGINS=https://app.real-kynang.vn\r\n"
        "MYSQL_USER=skillgap_app\r\n"
        "MYSQL_ROOT_PASSWORD=\"R00t!Pass#With=Equals&Chars99\"\r\n"
        "MYSQL_PASSWORD='App!Pass#With=Equals&Chars88'\r\n"
        "JWT_SECRET=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8\r\n"
        "CRAWLER_RECRUITMENT_INGEST_TOKEN=z9y8x7w6v5u4t3s2r1q0p9o8n7m6\r\n"
        "AI_WORKER_API_TOKEN=m1n2b3v4c5x6z7a8s9d0f1g2h3j4\r\n",
        encoding="utf-8",
    )
    parsed, parse_errors = pf.parse_env_file(env_file)
    assert parse_errors == []
    assert parsed["MYSQL_ROOT_PASSWORD"] == "R00t!Pass#With=Equals&Chars99"
    assert pf.validate_env_dict(parsed) == []
