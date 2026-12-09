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


def test_vercel_json_enforces_www_canonical_redirect():
    cfg = json.loads((APP_ROOT / "frontend" / "vercel.json").read_text(encoding="utf-8"))
    redirects = cfg.get("redirects") or []
    assert any(
        r.get("destination", "").startswith("https://skillgap.sbs/")
        and r.get("permanent") is True
        and any(h.get("type") == "host" and h.get("value") == "www.skillgap.sbs" for h in (r.get("has") or []))
        for r in redirects
    ), "vercel.json must permanently redirect www.skillgap.sbs to https://skillgap.sbs/"


def test_dockerfiles_share_lock_gid_10001_for_protected_regular():
    dockerfiles = [
        APP_ROOT / "backend" / "core-api-backend" / "Dockerfile.prod",
        APP_ROOT / "backend" / "ai-nlp-worker" / "Dockerfile",
        APP_ROOT / "backend" / "data-crawler" / "Dockerfile",
    ]
    for df in dockerfiles:
        txt = df.read_text(encoding="utf-8")
        assert "10001" in txt, f"{df} must use shared lock group GID 10001"
        assert "2775 /var/run/kynang-locks" in txt, f"{df} must set setgid 2775 on /var/run/kynang-locks"


def test_responsive_css_prevents_mobile_header_overlap_and_nav_clip():
    css = (APP_ROOT / "frontend" / "admin-web-dashboard" / "src" / "styles" / "responsive.css").read_text(encoding="utf-8")
    assert "position: sticky !important" in css
    assert "#publicMainContent" in css
    assert "justify-content: flex-start !important" in css
    assert "flex-wrap: wrap !important" in css


def test_auth_css_stacks_status_vertically_without_squeezing_form():
    css = (APP_ROOT / "frontend" / "auth-web" / "auth.css").read_text(encoding="utf-8")
    assert "flex-direction: column !important" in css
    assert "@media (max-width: 380px)" in css


def test_jobs_3nf_fallback_returns_real_3nf_rows_when_job_postings_empty():
    from sqlalchemy import create_engine, text as sa_text
    from sqlalchemy.orm import sessionmaker
    from src.models.job import JobPosting
    from src.models.skill import ExtractedSkill
    from src.modules.jobs.router import list_jobs, list_jobs_paged, get_job, CATALOG_3NF_ID_OFFSET

    engine = create_engine("sqlite:///:memory:")
    JobPosting.__table__.create(bind=engine)
    ExtractedSkill.__table__.create(bind=engine)
    with engine.begin() as conn:
        conn.execute(sa_text("CREATE TABLE industries (industry_id INTEGER PRIMARY KEY, industry_code TEXT, industry_name_vi TEXT)"))
        conn.execute(sa_text("CREATE TABLE positions (position_id INTEGER PRIMARY KEY, industry_id INTEGER, position_name TEXT)"))
        conn.execute(sa_text("CREATE TABLE companies (company_id INTEGER PRIMARY KEY, company_name TEXT)"))
        conn.execute(sa_text("CREATE TABLE provinces (province_id INTEGER PRIMARY KEY, province_name TEXT)"))
        conn.execute(sa_text("CREATE TABLE skills (skill_id INTEGER PRIMARY KEY, skill_name TEXT)"))
        conn.execute(sa_text(
            "CREATE TABLE jobs (job_id INTEGER PRIMARY KEY, posted_by_employer_id INTEGER, title TEXT, company_id INTEGER, "
            "position_id INTEGER, description TEXT, salary_min_vnd INTEGER, salary_max_vnd INTEGER, posted_date DATE, status TEXT)"
        ))
        conn.execute(sa_text("CREATE TABLE job_locations (job_location_id INTEGER PRIMARY KEY, job_id INTEGER, province_id INTEGER)"))
        conn.execute(sa_text("CREATE TABLE job_skills (job_id INTEGER, skill_id INTEGER)"))

        conn.execute(sa_text("INSERT INTO industries VALUES (1, 'IT', 'Công nghệ Thông tin')"))
        conn.execute(sa_text("INSERT INTO positions VALUES (1, 1, 'Backend Engineer')"))
        conn.execute(sa_text("INSERT INTO companies VALUES (1, 'Cong Ty QA 3NF')"))
        conn.execute(sa_text("INSERT INTO provinces VALUES (1, 'Cần Thơ')"))
        conn.execute(sa_text("INSERT INTO skills VALUES (1, 'Python'), (2, 'FastAPI')"))
        conn.execute(sa_text(
            "INSERT INTO jobs VALUES (501, NULL, 'Senior Python FastAPI Engineer', 1, 1, 'Build APIs', 20000000, 35000000, '2026-09-15', 'active')"
        ))
        conn.execute(sa_text("INSERT INTO job_locations VALUES (1, 501, 1)"))
        conn.execute(sa_text("INSERT INTO job_skills VALUES (501, 1), (501, 2)"))

    SessionTest = sessionmaker(bind=engine)
    db = SessionTest()
    try:
        expected_cid = CATALOG_3NF_ID_OFFSET + 501
        items = list_jobs(industry="IT", q="Python", limit=20, offset=0, db=db)
        assert len(items) == 1
        assert items[0].id == expected_cid
        assert items[0].source_3nf_job_id == 501
        assert items[0].source_origin == "3nf_catalog"
        assert items[0].can_apply is False
        assert items[0].company == "Cong Ty QA 3NF"
        assert set(items[0].skills) == {"Python", "FastAPI"}

        paged = list_jobs_paged(page=1, limit=12, offset=None, industry=None, q=None, db=db)
        assert paged.total == 1
        assert len(paged.items) == 1
        assert paged.items[0].id == expected_cid

        single = get_job(expected_cid, db=db)
        assert single.title == "Senior Python FastAPI Engineer"
    finally:
        db.close()


def test_frontend_zero_localstorage_jwt_reads_and_has_multitab_session_sync():
    import re
    fe_root = APP_ROOT / "frontend"
    bad = []
    pattern = re.compile(r"localStorage\.(getItem|setItem)\(\s*['\"](access_token|token)['\"]")
    for js_file in fe_root.rglob("*.js"):
        if "dist" in js_file.parts or "node_modules" in js_file.parts:
            continue
        txt = js_file.read_text(encoding="utf-8", errors="ignore")
        if pattern.search(txt):
            bad.append(str(js_file.relative_to(fe_root)))
    assert not bad, f"Legacy localStorage JWT access found in: {bad}"

    guards_js = (fe_root / "admin-web-dashboard" / "src" / "features" / "auth" / "auth-and-guards.js").read_text(encoding="utf-8")
    assert "syncSessionAcrossTabs" in guards_js
    assert "visibilitychange" in guards_js
