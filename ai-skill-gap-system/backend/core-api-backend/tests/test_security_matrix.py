"""
Comprehensive Security Matrix Regression Tests (SEC-01 .. SEC-12).
All tests run offline against isolated in-memory SQLite + FastAPI TestClient.
"""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from src.core.config import validate_production_settings
from src.core.security import create_access_token, get_password_hash
from src.database import Base, get_db
from src.models.course import CourseRecommendation
from src.models.skill import SkillCatalog
from src.models.user import User
from src.modules.auth import router as auth_mod
from src.modules.courses import router as courses_mod
from src.modules.crawler import admin_router as crawler_admin_mod
from src.modules.cv_analyzer import router as cv_mod
from src.modules.skills import router as skills_mod
from src.scripts.create_admin import provision_admin


@pytest.fixture
def sec_app(monkeypatch):
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_STARTUP_DB_WRITES", "false")
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _fk(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine, expire_on_commit=False)()

    pwd_hash = get_password_hash("StrongPass2026!")
    users = [
        User(id=1, email="admin@example.test", password_hash=pwd_hash, full_name="Admin", role="admin", is_active=True),
        User(id=2, email="worker@example.test", password_hash=pwd_hash, full_name="Worker", role="worker", is_active=True),
        User(id=3, email="employer@example.test", password_hash=pwd_hash, full_name="Employer", role="employer", is_active=True),
        User(id=4, email="provider1@example.test", password_hash=pwd_hash, full_name="Provider 1", role="course_provider", is_active=True),
        User(id=5, email="provider2@example.test", password_hash=pwd_hash, full_name="Provider 2", role="course_provider", is_active=True),
        User(id=6, email="admin@skillgap.com", password_hash=pwd_hash, full_name="Legacy Admin", role="admin", is_active=True),
    ]
    db.add_all(users)
    db.flush()

    db.add(SkillCatalog(id=10, skill_name="Python", industry="IT", demand_pct=70.0, supply_pct=30.0, gap_pct=40.0))
    db.flush()

    db.add(
        CourseRecommendation(
            id=100,
            skill_id=10,
            provider_id=4,
            course_name="Python Thực Chiến",
            platform="Test Academy",
            url="https://example.com/python",
            priority=1,
            status="approved",
            is_deleted=False,
        )
    )
    db.commit()

    app = FastAPI()
    app.include_router(auth_mod.router, prefix="/api/auth")
    app.include_router(crawler_admin_mod.router, prefix="/api/crawler")
    app.include_router(skills_mod.router, prefix="/api/skills")
    app.include_router(courses_mod.router, prefix="/api/courses")
    app.include_router(cv_mod.router, prefix="/api/cv")
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        yield client, db

    db.close()
    engine.dispose()


def _bearer(uid: int) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token({'sub': str(uid)})}"}


# ── SEC-01: Production Fail-Fast Validation ─────────────────────────────
def test_sec01_production_fail_fast_missing_or_weak_secrets(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("JWT_SECRET", "change-me-in-env")
    monkeypatch.setenv("DB_HOST", "mysql-db")
    monkeypatch.setenv("DB_NAME", "skill_intelligence")
    monkeypatch.setenv("DB_USER", "skillgap_user")
    monkeypatch.setenv("DB_PASS", "skillgap_pass")
    monkeypatch.setenv("COOKIE_SECURE", "false")
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:8080")
    monkeypatch.setenv("APP_STARTUP_DB_WRITES", "true")

    with pytest.raises(RuntimeError) as exc:
        validate_production_settings()
    msg = str(exc.value)
    assert "JWT_SECRET" in msg
    assert "DB_PASS" in msg
    assert "COOKIE_SECURE" in msg
    assert "CORS_ORIGINS" in msg
    assert "APP_STARTUP_DB_WRITES" in msg
    # Secret values must never be leaked into error text
    assert "change-me-in-env" not in msg
    assert "skillgap_pass" not in msg


def test_sec01_production_valid_config_passes(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("JWT_SECRET", "Xy9!kL2@mN4#pQ6$rS8%tU0^vW2&zA4*")
    monkeypatch.setenv("DB_HOST", "mysql-db")
    monkeypatch.setenv("DB_NAME", "skill_intelligence")
    monkeypatch.setenv("DB_USER", "skillgap_app")
    monkeypatch.setenv("DB_PASS", "Pr0d!DbP@ssw0rd#99")
    monkeypatch.setenv("COOKIE_SECURE", "true")
    monkeypatch.setenv("CORS_ORIGINS", "https://app.example.com")
    monkeypatch.setenv("APP_STARTUP_DB_WRITES", "false")
    monkeypatch.setenv("DEMO_EMPLOYER_LOGIN", "0")
    monkeypatch.setenv("NOTIFY_SIMULATE", "0")
    monkeypatch.setenv("CRAWLER_RECRUITMENT_INGEST_TOKEN", "IngestToken!234567890abcdefgh")
    monkeypatch.setenv("AI_WORKER_API_TOKEN", "WorkerToken!234567890ijklmnop")

    validate_production_settings()


# ── SEC-02: Create-Only Admin Provisioning & No Demo Password Bypass ────
def test_sec02_admin_provisioning_is_idempotent_create_only(sec_app):
    _, db = sec_app
    first = provision_admin(db, "ops.admin@example.test", "SecureAdmin2026!", "Ops Admin")
    assert first["created"] is True
    original_hash = db.query(User).filter(User.email == "ops.admin@example.test").first().password_hash

    second = provision_admin(db, "ops.admin@example.test", "AnotherPass2026!", "Overwrite Attempt")
    assert second["created"] is False
    db.expire_all()
    assert db.query(User).filter(User.email == "ops.admin@example.test").first().password_hash == original_hash

    with pytest.raises(ValueError):
        provision_admin(db, "weak@example.test", "admin123")


def test_sec02_no_hardcoded_demo_password_bypass_or_fuzzy_email(sec_app):
    client, _ = sec_app
    # admin@skillgap.com has real password StrongPass2026!, so legacy "admin123" MUST fail
    r1 = client.post("/api/auth/login", json={"email": "admin@skillgap.com", "password": "admin123"})
    assert r1.status_code == 401
    # Fuzzy prefix "admin" MUST NOT match admin@skillgap.com
    r2 = client.post("/api/auth/login", json={"email": "admin", "password": "StrongPass2026!"})
    assert r2.status_code == 401
    # Exact email + real password succeeds
    r3 = client.post("/api/auth/login", json={"email": "admin@skillgap.com", "password": "StrongPass2026!"})
    assert r3.status_code == 200


# ── SEC-03: ALL 17 Crawler Admin Endpoints Require Admin Role ───────────
@pytest.mark.parametrize(
    "method,path",
    [
        ("GET", "/api/crawler/status"),
        ("GET", "/api/crawler/diagnostics/stopping-jobs"),
        ("GET", "/api/crawler/stream"),
        ("GET", "/api/crawler/schedules"),
        ("PUT", "/api/crawler/schedules/1"),
        ("POST", "/api/crawler/jobs/start"),
        ("POST", "/api/crawler/jobs/1/stop"),
        ("GET", "/api/crawler/jobs/1/status"),
        ("GET", "/api/crawler/jobs/history"),
        ("GET", "/api/crawler/logs"),
        ("POST", "/api/crawler/dedup/analyze"),
        ("POST", "/api/crawler/cleaning/start"),
        ("GET", "/api/crawler/cleaning/job-1/status"),
        ("POST", "/api/crawler/quality-gate"),
        ("POST", "/api/crawler/export-json"),
        ("POST", "/api/crawler/cloud-sync"),
        ("POST", "/api/crawler/publish-dashboard"),
    ],
)
def test_sec03_crawler_admin_blocks_guest_and_non_admin(sec_app, method, path):
    client, _ = sec_app
    body = {} if method in ("POST", "PUT") else None
    # Guest -> 401
    res_guest = client.request(method, path, json=body)
    assert res_guest.status_code == 401
    # Worker / Employer / Provider -> 403
    for uid in (2, 3, 4):
        res_non_admin = client.request(method, path, headers=_bearer(uid), json=body)
        assert res_non_admin.status_code == 403


# ── SEC-04: PUT /api/skills/{id} Requires Admin or Least-Privilege Worker Token
def test_sec04_put_skill_rbac_and_worker_token(sec_app, monkeypatch):
    client, db = sec_app
    monkeypatch.setenv("AI_WORKER_API_TOKEN", "WorkerToken!234567890ijklmnop")

    # Guest -> 401
    assert client.put("/api/skills/10", json={"gap_pct": 12.5}).status_code == 401
    # Non-admin users -> 403
    for uid in (2, 3, 4):
        assert client.put("/api/skills/10", headers=_bearer(uid), json={"gap_pct": 12.5}).status_code == 403
    # Wrong worker token -> 401
    assert client.put("/api/skills/10", headers={"X-AI-Worker-Token": "wrong"}, json={"gap_pct": 12.5}).status_code == 401
    # Valid worker token -> 200 (including signed negative gap when supply > demand)
    ok = client.put(
        "/api/skills/10",
        headers={"X-AI-Worker-Token": "WorkerToken!234567890ijklmnop"},
        json={"demand_pct": 20.0, "supply_pct": 55.0, "gap_pct": -35.0},
    )
    assert ok.status_code == 200
    assert ok.json()["gap_pct"] == -35.0
    # Out-of-bounds value -> 422
    assert client.put("/api/skills/10", headers=_bearer(1), json={"demand_pct": 250.0}).status_code == 422
    assert client.put("/api/skills/10", headers=_bearer(1), json={"gap_pct": -105.0}).status_code == 422


# ── SEC-05: Courses RBAC, Ownership & Anti-Open-Redirect ────────────────
def test_sec05_courses_rbac_ownership_and_redirect(sec_app):
    client, db = sec_app
    payload = {"course_name": "Unauthorized Course", "skill_id": 10, "status": "approved"}

    # Guest & non-provider roles cannot create/edit/delete
    assert client.post("/api/courses/", json=payload).status_code == 401
    assert client.post("/api/courses/", headers=_bearer(2), json=payload).status_code == 403
    assert client.put("/api/courses/100", json={"course_name": "Hacked"}).status_code == 401
    assert client.put("/api/courses/100", headers=_bearer(2), json={"course_name": "Hacked"}).status_code == 403
    assert client.delete("/api/courses/100").status_code == 401
    assert client.delete("/api/courses/100", headers=_bearer(3)).status_code == 403

    # Provider 2 cannot edit/delete Provider 1's course (IDOR/BOLA)
    assert client.put("/api/courses/100", headers=_bearer(5), json={"course_name": "Stolen"}).status_code == 403
    assert client.delete("/api/courses/100", headers=_bearer(5)).status_code == 403

    # Provider 1 creates course -> status forced to 'pending' even if payload asked for 'approved'
    created = client.post("/api/courses/", headers=_bearer(4), json=payload)
    assert created.status_code == 201
    assert created.json()["status"] == "pending"
    assert created.json()["provider_id"] == 4

    # Unsafe URL schemes / protocol-relative / control chars / userinfo rejected
    for unsafe_url in (
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "//evil.example.net/phish",
        "https://user:pass@example.com/x",
        "https://example.com/\r\nSet-Cookie:a=1",
    ):
        bad_url = client.post(
            "/api/courses/",
            headers=_bearer(4),
            json={"course_name": "Bad URL Course", "skill_id": 10, "url": unsafe_url},
        )
        assert bad_url.status_code == 400, f"Expected 400 for {unsafe_url}"


# ── SEC-06: BCrypt 72-byte Guard & Logout Revocation ────────────────────
def test_sec06_register_rejects_over_72_bytes_and_logout_revokes_bearer(sec_app):
    client, _ = sec_app
    long_pwd = "A1" * 40  # 80 bytes
    r = client.post(
        "/api/auth/register",
        json={"role": "worker", "email": "longpwd@example.test", "password": long_pwd, "full_name": "Long"},
    )
    assert r.status_code == 422

    # Login and logout via Bearer token
    login = client.post("/api/auth/login", json={"email": "worker@example.test", "password": "StrongPass2026!"})
    assert login.status_code == 200
    tok = login.json()["access_token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 200
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {tok}"}).status_code == 200
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 401


# ── SEC-07: CORS & CSRF Middleware on Main App ──────────────────────────
def test_sec07_cors_no_wildcard_and_csrf_blocks_untrusted_unsafe_methods(monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("CORS_ORIGINS", "https://trusted.example.com")
    from src.main import app as main_app

    with TestClient(main_app) as client:
        for method in ("POST", "PUT", "PATCH", "DELETE"):
            res = client.request(
                method,
                "/api/skills/1",
                headers={"Origin": "https://evil.example.net"},
                json={},
            )
            assert res.status_code == 403
            assert res.headers.get("access-control-allow-origin") != "https://evil.example.net"


# ── SEC-11: CV Analyzer Requires Explicit Consent for External LLM ──────
def test_sec11_cv_analyze_blocks_external_llm_without_consent(sec_app, monkeypatch):
    client, _ = sec_app
    called = {"count": 0}

    def _boom(_text: str):
        called["count"] += 1
        raise AssertionError("External LLM must not be called when allow_external_llm=False")

    monkeypatch.setattr(cv_mod, "call_multi_provider_llm_analyzer", _boom)

    res = client.post(
        "/api/cv/analyze",
        json={"cv_text": "Nguyễn Văn A - Python, SQL, FastAPI, Docker"},
    )
    assert res.status_code == 200
    body = res.json()
    assert called["count"] == 0
    assert body["privacy"]["external_llm_consent"] is False
    assert body["privacy"]["external_llm_used"] is False
    assert body["analytics_persisted"] is False


# ── G07: URL.create Safely Encodes Special Characters in DB Password ────
def test_g07_database_url_encodes_special_chars():
    url = URL.create(
        drivername="mysql+pymysql",
        username="app_user",
        password="p@ss:w/rd#123%!",
        host="mysql-db",
        port=3306,
        database="skill_intelligence",
        query={"charset": "utf8mb4"},
    )
    rendered = url.render_as_string(hide_password=False)
    assert "p%40ss%3Aw%2Frd%23123%25%21" in rendered


# ── V3-JWT-01: Preview Token Cannot Be Used As Access Token ─────────────
def test_v3_jwt_preview_token_rejected_as_access_token(sec_app):
    import jwt
    from datetime import datetime, timedelta, timezone
    from src.core.security import ALGORITHM, SECRET_KEY, decode_access_token

    forged_purpose = jwt.encode(
        {
            "sub": "1",
            "purpose": "notification-preview",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    assert decode_access_token(forged_purpose) is None

    wrong_type = jwt.encode(
        {
            "sub": "1",
            "type": "preview",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    assert decode_access_token(wrong_type) is None

    client, _ = sec_app
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged_purpose}"}).status_code == 401
