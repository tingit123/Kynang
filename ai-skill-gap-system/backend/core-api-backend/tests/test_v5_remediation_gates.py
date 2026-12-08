"""
V5 Remediation Regression Tests:
- Auth demo endpoint completely absent from FastAPI routes & OpenAPI
- CV cloud LLM prompt PII redaction (email, phone, national ID)
- sync_survey.py & sync_employer_survey.py fail-fast env / HTTPS guards (no hardcoded secrets)
- Frontend static security invariants (no localStorage JWT writes, no demo/employer calls, no role-switcher buttons)
"""
from pathlib import Path
from unittest.mock import MagicMock, patch
import importlib.util
import os
import pytest


REPO_APP_ROOT = Path(__file__).resolve().parents[3]


def test_demo_employer_route_absent_from_app_and_openapi():
    from src.main import app

    paths = [getattr(r, "path", "") for r in app.routes]
    assert not any("demo/employer" in p for p in paths), f"Forbidden demo route found: {paths}"


def test_cv_cloud_prompt_redacts_pii_before_outbound_call(monkeypatch):
    from src.modules.cv_analyzer import router as cv_router

    captured = {}

    class FakeResp:
        status_code = 200

        def json(self):
            return {
                "candidates": [{
                    "content": {
                        "parts": [{
                            "text": '{"candidate_name":"Test","previous_role":"Intern","target_role":"Backend","match_percentage":70,"all_detected_skills":["Python"],"matched_skills":["Python"],"missing_skills":["Docker"],"ai_assessment":"Good","learning_roadmap":[]}'
                        }]
                    }
                }]
            }

    class FakeClient:
        def __init__(self, *a, **kw):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def post(self, url, json=None, headers=None):
            captured["url"] = url
            captured["prompt"] = json["contents"][0]["parts"][0]["text"]
            return FakeResp()

    monkeypatch.setenv("GEMINI_API_KEY", "AIzaFakeKeyForUnitTest1234567890")
    monkeypatch.setenv("EVIDENCE_GEMINI_MODEL", "gemini-3.5-flash-lite")
    with patch("httpx.Client", FakeClient):
        res = cv_router.call_multi_provider_llm_analyzer(
            "Nguyen Van A | Email: secret.user@example.com | Phone: 0912345678 | CCCD: 092099001234 | Skills: Python, SQL"
        )

    assert res is not None
    assert "secret.user@example.com" not in captured["prompt"]
    assert "0912345678" not in captured["prompt"]
    assert "092099001234" not in captured["prompt"]
    assert "[EMAIL_REDACTED]" in captured["prompt"]
    assert "[PHONE_REDACTED]" in captured["prompt"]
    assert "[ID_REDACTED]" in captured["prompt"]


@pytest.mark.parametrize("script_name,fn_name", [
    ("sync_survey.py", "sync_survey_data"),
    ("sync_employer_survey.py", "sync_employer_survey_data"),
])
def test_sync_scripts_fail_fast_without_secrets_and_require_https(monkeypatch, script_name, fn_name):
    script_path = REPO_APP_ROOT / script_name
    assert script_path.exists(), f"Missing {script_path}"
    src = script_path.read_text(encoding="utf-8")
    assert "skillgap_pass" not in src, f"Hardcoded password still present in {script_name}"
    assert "D:\\Kynang" not in src, f"Hardcoded Windows drive path still present in {script_name}"

    spec = importlib.util.spec_from_file_location(script_name.replace(".py", ""), script_path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    monkeypatch.delenv("DB_PASS", raising=False)
    monkeypatch.delenv("MYSQL_PASSWORD", raising=False)
    with pytest.raises(RuntimeError):
        mod._build_db_config()

    fn = getattr(mod, fn_name)
    with pytest.raises(ValueError):
        fn("http://insecure.example.com/exec", dry_run=True)


def test_frontend_static_security_invariants():
    fe_root = REPO_APP_ROOT / "frontend" / "admin-web-dashboard" / "src"
    profile_js = (fe_root / "features" / "auth" / "profile-and-modals.js").read_text(encoding="utf-8")
    assert "localStorage.setItem('access_token'" not in profile_js
    assert "localStorage.setItem('token'" not in profile_js
    assert "demo/employer" not in profile_js
    assert "event.source !== frame.contentWindow" in profile_js

    for html_path in fe_root.rglob("*.html"):
        text = html_path.read_text(encoding="utf-8")
        assert "Chuyển Đổi Role Nhanh" not in text, f"Demo role switcher found in {html_path}"
        assert "data-u430-role-select" not in text, f"U430 role switcher found in {html_path}"
