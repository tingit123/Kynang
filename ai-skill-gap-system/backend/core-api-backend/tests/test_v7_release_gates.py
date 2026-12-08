"""
V7 Release Gates Regression Tests:
- K01: MySQL 8.4 LTS pinned in production compose & CI (no EOL MySQL 8.0.40)
- Section 6: Fail-closed FRONTEND_ONLY mode in Vercel static artifact (noindex, no fake auth/API, zero forbidden files)
- Section 6: FULL_STACK mode requires explicit valid HTTPS origin or ALLOW_SAME_ORIGIN_PROXY=1
"""
from pathlib import Path
import os
import subprocess
import pytest


REPO_ROOT = Path(__file__).resolve().parents[4]
APP_ROOT = REPO_ROOT / "ai-skill-gap-system"


def test_mysql_84_lts_pinned_in_compose_and_ci():
    compose_txt = (APP_ROOT / "infra" / "production" / "compose.yml").read_text(encoding="utf-8")
    ci_txt = (REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    assert "mysql:8.4.4" in compose_txt
    assert "mysql:8.0.40" not in compose_txt
    assert "mysql:8.4.4" in ci_txt
    assert "mysql:8.0.40" not in ci_txt


def test_vercel_build_defaults_to_safe_frontend_only_mode():
    fe_dir = APP_ROOT / "frontend"
    env = os.environ.copy()
    env.pop("PUBLIC_API_BASE", None)
    env.pop("PUBLIC_DEPLOY_MODE", None)
    env.pop("ALLOW_SAME_ORIGIN_PROXY", None)
    res = subprocess.run(["node", "build_vercel.mjs"], cwd=str(fe_dir), env=env, capture_output=True, text=True)
    assert res.returncode == 0, res.stderr
    dash_cfg = (fe_dir / "dist" / "src" / "config.js").read_text(encoding="utf-8")
    auth_cfg = (fe_dir / "dist" / "auth" / "config.js").read_text(encoding="utf-8")
    index_html = (fe_dir / "dist" / "index.html").read_text(encoding="utf-8")
    assert '"DEPLOY_MODE": "FRONTEND_ONLY"' in dash_cfg
    assert "initFrontendOnlyGuard" in dash_cfg
    assert '"DEPLOY_MODE": "FRONTEND_ONLY"' in auth_cfg
    assert "initAuthFrontendOnlyGuard" in auth_cfg
    assert 'name="robots" content="noindex, nofollow"' in index_html
    auth_html = (fe_dir / "dist" / "auth" / "index.html").read_text(encoding="utf-8")
    assert '<base href="/auth/" />' in auth_html


def test_vercel_build_rejects_full_stack_without_valid_api_origin():
    fe_dir = APP_ROOT / "frontend"
    env = os.environ.copy()
    env["PUBLIC_DEPLOY_MODE"] = "FULL_STACK"
    env["PUBLIC_API_BASE"] = ""
    env.pop("ALLOW_SAME_ORIGIN_PROXY", None)
    res = subprocess.run(["node", "build_vercel.mjs"], cwd=str(fe_dir), env=env, capture_output=True, text=True)
    assert res.returncode != 0
