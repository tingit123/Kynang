"""
V7 & V10 Release Gates Regression Tests:
- V8-01/V8-02: deploy_vps.sh defaults to dry-run, requires --apply, pulls immutable images (--no-build), integrates release_manager.py
- V8-03/V8-04: Independent nlp/crawler profiles, shared heavy_job_locks volume, crash-safe admission semaphore on OSError
- V8-05/V8-10/V8-11: Explicit PUBLIC_DEPLOY_MODE, strict URL validation, path-scoped allowlist, zero preview/monkeypatch in FULL_STACK
- V8-06: Zero browser localStorage JWT reads in auth-and-guards.js
- V8-07: MySQL 8.4.13.1 LTS & Caddy 2.11.9-alpine pinned in compose & CI
"""
from pathlib import Path
import json
import os
import subprocess
import pytest


REPO_ROOT = Path(__file__).resolve().parents[4]
APP_ROOT = REPO_ROOT / "ai-skill-gap-system"


def test_mysql_84_lts_pinned_in_compose_and_ci():
    compose_txt = (APP_ROOT / "infra" / "production" / "compose.yml").read_text(encoding="utf-8")
    ci_txt = (REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    assert "mysql:8.4.13.1" in compose_txt
    assert "mysql:8.0.40" not in compose_txt
    assert "mysql:8.4.13.1" in ci_txt
    assert "mysql:8.0.40" not in ci_txt
    assert "caddy:2.11.9-alpine" in compose_txt


def test_compose_separates_worker_profiles_and_mounts_shared_lock():
    compose_txt = (APP_ROOT / "infra" / "production" / "compose.yml").read_text(encoding="utf-8")
    assert 'profiles: ["nlp"]' in compose_txt
    assert 'profiles: ["crawler"]' in compose_txt
    assert 'profiles: ["workers"]' not in compose_txt
    assert "heavy_job_locks:/var/run/kynang-locks" in compose_txt
    assert "HEAVY_JOB_LOCK_FILE: /var/run/kynang-locks/heavy.lock" in compose_txt


def test_deploy_vps_defaults_dry_run_and_never_builds_on_vps():
    import re
    deploy_txt = (APP_ROOT / "scripts" / "deploy" / "deploy_vps.sh").read_text(encoding="utf-8")
    code_lines = "\n".join(line for line in deploy_txt.splitlines() if not line.lstrip().startswith("#"))
    assert 'APPLY="false"' in code_lines
    assert "--apply)" in code_lines
    assert "release_manager.py" in code_lines
    assert not re.search(r"docker\s+compose\b[^\n]*(?<!-)build\b", code_lines)
    assert " up -d --no-build" in code_lines
    assert "flock -n" in code_lines


def test_auth_and_guards_does_not_read_localstorage_jwt():
    auth_js = (
        APP_ROOT / "frontend" / "admin-web-dashboard" / "src" / "features" / "auth" / "auth-and-guards.js"
    ).read_text(encoding="utf-8")
    assert "localStorage.getItem('access_token')" not in auth_js
    assert "localStorage.getItem('token')" not in auth_js


def test_admission_releases_semaphore_on_file_open_os_error(monkeypatch, tmp_path):
    from fastapi import HTTPException
    from src.core.admission import HeavyJobAdmission

    adm = HeavyJobAdmission(max_concurrent=1, retry_after_seconds=5)
    # Point lock file to an existing directory so open(..., "a+") raises IsADirectoryError/PermissionError (OSError)
    monkeypatch.setenv("HEAVY_JOB_LOCK_FILE", str(tmp_path))
    with pytest.raises(HTTPException) as exc_info:
        with adm.guard("cv_ocr"):
            pass
    assert exc_info.value.status_code == 503
    assert exc_info.value.headers.get("Retry-After") == "5"

    # Semaphore must NOT be leaked: subsequent call without broken lock must succeed immediately!
    monkeypatch.delenv("HEAVY_JOB_LOCK_FILE", raising=False)
    with adm.guard("cv_ocr") as ctx:
        assert ctx["job_type"] == "cv_ocr"
    snap = adm.snapshot()
    assert snap["active"] == 0
    assert snap["completed_total"] == 1
    assert snap["rejected_total"] == 1


def test_vercel_build_requires_explicit_mode():
    fe_dir = APP_ROOT / "frontend"
    env = os.environ.copy()
    env.pop("PUBLIC_API_BASE", None)
    env.pop("PUBLIC_DEPLOY_MODE", None)
    env.pop("ALLOW_SAME_ORIGIN_PROXY", None)
    res = subprocess.run(["node", "build_vercel.mjs"], cwd=str(fe_dir), env=env, capture_output=True, text=True)
    assert res.returncode != 0


def test_vercel_build_explicit_frontend_only_mode():
    fe_dir = APP_ROOT / "frontend"
    env = os.environ.copy()
    env["PUBLIC_DEPLOY_MODE"] = "FRONTEND_ONLY"
    env["PUBLIC_API_BASE"] = ""
    env.pop("ALLOW_SAME_ORIGIN_PROXY", None)
    res = subprocess.run(["node", "build_vercel.mjs"], cwd=str(fe_dir), env=env, capture_output=True, text=True)
    assert res.returncode == 0, res.stderr
    dash_cfg = (fe_dir / "dist" / "src" / "config.js").read_text(encoding="utf-8")
    auth_cfg = (fe_dir / "dist" / "auth" / "config.js").read_text(encoding="utf-8")
    index_html = (fe_dir / "dist" / "index.html").read_text(encoding="utf-8")
    assert '"DEPLOY_MODE": "FRONTEND_ONLY"' in dash_cfg
    assert "initFrontendOnlyMaintenanceGuard" in dash_cfg
    assert "window.fetch =" not in dash_cfg
    assert '"DEPLOY_MODE": "FRONTEND_ONLY"' in auth_cfg
    assert 'name="robots" content="noindex, nofollow"' in index_html
    auth_html = (fe_dir / "dist" / "auth" / "index.html").read_text(encoding="utf-8")
    assert '<base href="/auth/" />' in auth_html


def test_vercel_build_full_stack_mode_has_zero_preview_or_noindex():
    fe_dir = APP_ROOT / "frontend"
    env = os.environ.copy()
    env["PUBLIC_DEPLOY_MODE"] = "FULL_STACK"
    env["PUBLIC_API_BASE"] = "https://api.skillgap.sbs"
    env["PUBLIC_AUTH_URL"] = "/auth"
    res = subprocess.run(["node", "build_vercel.mjs"], cwd=str(fe_dir), env=env, capture_output=True, text=True)
    assert res.returncode == 0, res.stderr
    dash_cfg = (fe_dir / "dist" / "src" / "config.js").read_text(encoding="utf-8")
    auth_cfg = (fe_dir / "dist" / "auth" / "config.js").read_text(encoding="utf-8")
    index_html = (fe_dir / "dist" / "index.html").read_text(encoding="utf-8")
    manifest = json.loads((fe_dir / "dist" / "release-manifest.json").read_text(encoding="utf-8"))
    assert '"DEPLOY_MODE": "FULL_STACK"' in dash_cfg
    assert "frontendOnlyBanner" not in dash_cfg
    assert "window.fetch =" not in dash_cfg
    assert "authFrontendOnlyBanner" not in auth_cfg
    assert 'name="robots" content="noindex, nofollow"' not in index_html
    assert manifest["deploy_mode"] == "FULL_STACK"
    assert manifest["api_topology"] == "direct_https_api"


@pytest.mark.parametrize(
    "bad_api",
    [
        "",
        "//evil.example.com",
        "http://api.skillgap.sbs",
        "https://user:pass@api.skillgap.sbs",
        "https://api.skillgap.sbs?foo=1",
        "https://api.skillgap.sbs#frag",
        "https://localhost:8000",
        "https://127.0.0.1:8000",
        "https://192.168.1.10",
        "https://api.skillgap.sbs/extra/path",
    ],
)
def test_vercel_build_rejects_invalid_full_stack_api_origins(bad_api):
    fe_dir = APP_ROOT / "frontend"
    env = os.environ.copy()
    env["PUBLIC_DEPLOY_MODE"] = "FULL_STACK"
    env["PUBLIC_API_BASE"] = bad_api
    env.pop("ALLOW_SAME_ORIGIN_PROXY", None)
    env.pop("ALLOW_LOCALHOST_BUILD", None)
    res = subprocess.run(["node", "build_vercel.mjs"], cwd=str(fe_dir), env=env, capture_output=True, text=True)
    assert res.returncode != 0, f"Should have rejected PUBLIC_API_BASE={bad_api!r}"
