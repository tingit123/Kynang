"""
Tests for Course Provider Portal Module (`/api/provider/profile` & `/api/provider/analytics`):
- HttpOnly cookie authentication & RBAC (`course_provider`, `provider`, `admin`)
- Strict ownership isolation on `course_providers` and `course_recommendations`
- Live MySQL/SQLAlchemy analytics, redirect click tracking, and market skill gaps
"""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from src.core.security import create_access_token, get_password_hash, verify_password
from src.database import Base, get_db
from src.models.course import CourseRecommendation
from src.models.skill import SkillCatalog
from src.models.user import CourseProvider, User
from src.modules.courses import router as courses_mod
from src.modules.provider import router as provider_mod


@pytest.fixture
def provider_app(monkeypatch):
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
    db.add_all(
        [
            User(id=1, email="admin@example.test", password_hash=pwd_hash, full_name="Admin", role="admin", is_active=True),
            User(id=2, email="worker@example.test", password_hash=pwd_hash, full_name="Worker", role="worker", is_active=True),
            User(id=3, email="employer@example.test", password_hash=pwd_hash, full_name="Employer", role="employer", is_active=True),
            User(id=4, email="prov1@example.test", password_hash=pwd_hash, full_name="Rep One", role="course_provider", company_name="Mekong Academy", is_active=True),
            User(id=5, email="prov2@example.test", password_hash=pwd_hash, full_name="Rep Two", role="course_provider", company_name="Delta Center", is_active=True),
        ]
    )
    db.flush()

    db.add_all(
        [
            CourseProvider(provider_id=10, user_id=4, provider_name="Mekong Academy", website="https://mekong.edu.vn", description="Center 1", is_verified=True),
            CourseProvider(provider_id=11, user_id=5, provider_name="Delta Center", website="https://delta.edu.vn", description="Center 2", is_verified=False),
        ]
    )
    db.add_all(
        [
            SkillCatalog(id=101, skill_name="Python", industry="IT", demand_pct=72.0, supply_pct=28.0, gap_pct=44.0, trend_pct="+8%"),
            SkillCatalog(id=102, skill_name="SQL", industry="IT", demand_pct=65.0, supply_pct=35.0, gap_pct=30.0, trend_pct="+5%"),
            SkillCatalog(id=103, skill_name="Logistics Ops", industry="logistics", demand_pct=50.0, supply_pct=20.0, gap_pct=30.0, trend_pct="+4%"),
        ]
    )
    db.flush()

    db.add_all(
        [
            CourseRecommendation(
                id=201,
                skill_id=101,
                provider_id=4,
                course_name="Python Backend Pro",
                platform="Mekong Academy",
                url="https://mekong.edu.vn/python",
                priority=1,
                status="approved",
                click_count=12,
                industry="IT",
                is_deleted=False,
            ),
            CourseRecommendation(
                id=202,
                skill_id=101,
                provider_id=4,
                course_name="Python FastAPI Draft",
                platform="Mekong Academy",
                url="https://mekong.edu.vn/fastapi",
                priority=2,
                status="pending",
                click_count=3,
                industry="IT",
                is_deleted=False,
            ),
            CourseRecommendation(
                id=203,
                skill_id=102,
                provider_id=5,
                course_name="Other Provider SQL",
                platform="Delta Center",
                url="https://delta.edu.vn/sql",
                priority=1,
                status="approved",
                click_count=99,
                industry="IT",
                is_deleted=False,
            ),
        ]
    )
    db.commit()

    app = FastAPI()
    app.include_router(provider_mod.router, prefix="/api/provider")
    app.include_router(courses_mod.router, prefix="/api/courses")
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        yield client, db

    db.close()
    engine.dispose()


def _cookie_for(uid: int) -> dict[str, str]:
    return {"access_token": create_access_token({"sub": str(uid)})}


def test_provider_rbac_requires_httponly_cookie_and_provider_role(provider_app):
    client, _ = provider_app

    # Unauthenticated -> 401
    assert client.get("/api/provider/profile").status_code == 401
    assert client.put("/api/provider/profile", json={"provider_name": "X"}).status_code == 401
    assert client.get("/api/provider/analytics").status_code == 401

    # Worker & Employer -> 403
    for forbidden_uid in (2, 3):
        client.cookies.clear()
        client.cookies.update(_cookie_for(forbidden_uid))
        assert client.get("/api/provider/profile").status_code == 403
        assert client.put("/api/provider/profile", json={"provider_name": "X"}).status_code == 403
        assert client.get("/api/provider/analytics").status_code == 403


def test_provider_profile_get_update_ownership_and_password(provider_app):
    client, db = provider_app
    client.cookies.clear()
    client.cookies.update(_cookie_for(4))

    r_get = client.get("/api/provider/profile")
    assert r_get.status_code == 200
    body = r_get.json()
    assert body["provider_name"] == "Mekong Academy"
    assert body["website"] == "https://mekong.edu.vn"
    assert body["full_name"] == "Rep One"

    # Cannot take provider2's center name -> 409
    r_dup = client.put("/api/provider/profile", json={"provider_name": "Delta Center"})
    assert r_dup.status_code == 409

    # Reject unsafe non-http URL -> 400
    r_bad_url = client.put("/api/provider/profile", json={"website": "javascript:alert(1)"})
    assert r_bad_url.status_code == 400

    # Valid update persists to both course_providers & users, leaving provider 2 untouched
    r_upd = client.put(
        "/api/provider/profile",
        json={
            "provider_name": "Mekong Skills Hub",
            "website": "https://hub.mekong.edu.vn",
            "description": "Updated training center description",
            "logo_url": "https://hub.mekong.edu.vn/logo.png",
            "full_name": "Tran Thanh Hai",
        },
    )
    assert r_upd.status_code == 200
    updated = r_upd.json()
    assert updated["provider_name"] == "Mekong Skills Hub"
    assert updated["full_name"] == "Tran Thanh Hai"
    assert updated["logo_url"] == "https://hub.mekong.edu.vn/logo.png"

    cp2 = db.query(CourseProvider).filter(CourseProvider.user_id == 5).first()
    assert cp2.provider_name == "Delta Center"

    # Password update validation & success
    r_wrong_pw = client.put(
        "/api/provider/profile",
        json={"current_password": "WrongPassword!", "new_password": "NewStrongPass2026!"},
    )
    assert r_wrong_pw.status_code == 400

    r_ok_pw = client.put(
        "/api/provider/profile",
        json={"current_password": "StrongPass2026!", "new_password": "NewStrongPass2026!"},
    )
    assert r_ok_pw.status_code == 200
    u4 = db.query(User).filter(User.id == 4).first()
    assert verify_password("NewStrongPass2026!", u4.password_hash)


def test_provider_analytics_isolation_and_click_tracking(provider_app):
    client, _ = provider_app
    client.cookies.clear()
    client.cookies.update(_cookie_for(4))

    # Simulate 2 learner redirect clicks on course 201
    for _ in range(2):
        redir = client.get("/api/courses/redirect/201", follow_redirects=False)
        assert redir.status_code == 302

    res = client.get("/api/provider/analytics")
    assert res.status_code == 200
    stats = res.json()

    # Provider 1 owns 2 courses (201: 14 clicks approved, 202: 3 clicks pending); Provider 2's 99 clicks excluded!
    assert stats["total_courses"] == 2
    assert stats["active_courses"] == 1
    assert stats["pending_courses"] == 1
    assert stats["total_clicks"] == 17
    assert stats["top_course"]["id"] == 201
    assert stats["top_course"]["click_count"] == 14

    gaps_by_name = {g["skill_name"]: g for g in stats["market_skill_gaps"]}
    assert gaps_by_name["Python"]["has_my_course"] is True
    assert gaps_by_name["SQL"]["has_my_course"] is False


def test_provider_course_created_pending_and_admin_approval(provider_app):
    client, _ = provider_app

    # Provider creates a course -> must start as pending
    client.cookies.clear()
    client.cookies.update(_cookie_for(4))
    r_create = client.post(
        "/api/courses/",
        json={
            "course_name": "FastAPI Production",
            "skill_name": "Python",
            "industry": "IT",
            "platform": "Mekong Academy",
            "url": "https://mekong.edu.vn/fastapi",
            "priority": 1,
            "status": "active",  # provider cannot self-approve
            "outcomes": "Xây API thực tế",
            "skills_acquired": "Python, FastAPI",
            "tools_acquired": "FastAPI, Docker",
        },
    )
    assert r_create.status_code == 201
    created = r_create.json()
    assert created["status"] == "pending"
    cid = created["id"]

    # Non-admin provider cannot change status to active via PUT
    r_self = client.put(f"/api/courses/{cid}", json={"status": "active"})
    assert r_self.status_code == 200
    assert r_self.json()["status"] == "pending"

    # Public active course listing does not include unapproved course yet
    r_pub_before = client.get("/api/courses/?status=active")
    assert r_pub_before.status_code == 200
    assert all(c["id"] != cid for c in r_pub_before.json())

    # Admin reviews all courses and approves -> public active listing includes it
    client.cookies.clear()
    client.cookies.update(_cookie_for(1))
    r_all = client.get("/api/courses/?status=all")
    assert r_all.status_code == 200
    assert any(c["id"] == cid and c["status"] == "pending" for c in r_all.json())

    r_approve = client.put(f"/api/courses/{cid}", json={"status": "active"})
    assert r_approve.status_code == 200
    assert r_approve.json()["status"] == "active"

    r_pub_after = client.get("/api/courses/?status=active")
    assert r_pub_after.status_code == 200
    assert any(c["id"] == cid and c["status"] == "active" for c in r_pub_after.json())
