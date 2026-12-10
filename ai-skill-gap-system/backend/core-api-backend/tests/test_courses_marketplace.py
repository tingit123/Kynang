"""Comprehensive tests for the 2-sided AI Courses Marketplace & Commission Platform."""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from src.core.security import create_access_token, get_password_hash
from src.database import Base, get_db
from src.models.user import User
from src.modules.courses import router as courses_mod
from src.modules.courses.seed import ensure_marketplace_seed, SEED_AI_COURSES


@pytest.fixture
def mkt_app(monkeypatch):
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

    import src.models.course  # noqa: F401
    import src.models.user    # noqa: F401
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine, expire_on_commit=False)()

    pwd_hash = get_password_hash("StrongPass2026!")
    users = [
        User(id=1, email="admin@example.test", password_hash=pwd_hash, full_name="Admin", role="admin", is_active=True),
        User(id=2, email="worker@example.test", password_hash=pwd_hash, full_name="Nguyễn An", role="worker", is_active=True),
        User(id=3, email="seller1@example.test", password_hash=pwd_hash, full_name="Seller Một", role="course_provider", is_active=True, company_name="AI Lab One"),
        User(id=4, email="seller2@example.test", password_hash=pwd_hash, full_name="Seller Hai", role="course_provider", is_active=True, company_name="AI Lab Two"),
    ]
    db.add_all(users)
    db.commit()

    ensure_marketplace_seed(db, create_demo_orders=True)

    app = FastAPI()
    app.include_router(courses_mod.router, prefix="/api/courses")
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        yield client, db

    db.close()
    engine.dispose()


def _bearer(uid: int) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token({'sub': str(uid)})}"}


def test_seed_contains_at_least_10_courses_and_filters_work(mkt_app):
    client, db = mkt_app
    resp = client.get("/api/courses/marketplace")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 10
    assert data["total"] == len(SEED_AI_COURSES)
    assert "commission_rate" not in data["items"][0]

    free_resp = client.get("/api/courses/marketplace", params={"price_type": "free"})
    assert free_resp.status_code == 200
    assert free_resp.json()["total"] >= 2
    assert all(item["is_free"] is True and item["price"] == 0 for item in free_resp.json()["items"])

    paid_resp = client.get("/api/courses/marketplace", params={"price_type": "paid"})
    assert paid_resp.status_code == 200
    assert all(item["is_free"] is False and item["price"] > 0 for item in paid_resp.json()["items"])

    search_resp = client.get("/api/courses/marketplace", params={"q": "RAG"})
    assert search_resp.status_code == 200
    assert search_resp.json()["total"] >= 1
    assert "RAG" in search_resp.json()["items"][0]["title"]


def test_course_detail_and_order_commission_lifecycle(mkt_app):
    client, _ = mkt_app
    detail = client.get("/api/courses/marketplace/rag_practice")
    assert detail.status_code == 200
    course = detail.json()
    assert course["slug"] == "rag_practice"
    assert len(course["syllabus"]) >= 2
    assert len(course["outcomes"]) >= 2

    # Worker buys paid course -> default 15% commission calculated cleanly
    order_resp = client.post(
        f"/api/courses/marketplace/{course['id']}/orders",
        headers=_bearer(2),
        json={"buyer_phone": "0909123456", "payment_method": "bank_transfer"},
    )
    assert order_resp.status_code == 201
    order = order_resp.json()
    assert order["gross_amount"] == 1490000
    assert order["commission_rate"] == 15.0
    assert order["commission_amount"] == int(round(1490000 * 0.15))
    assert order["commission_amount"] + order["seller_net_amount"] == order["gross_amount"]
    assert order["course_url"] == course["course_url"]

    # Duplicate active enrollment for the same user returns 409 Conflict
    dup_resp = client.post(
        f"/api/courses/marketplace/{course['id']}/orders",
        headers=_bearer(2),
        json={"payment_method": "bank_transfer"},
    )
    assert dup_resp.status_code == 409

    # Worker sees course in /orders/my and marked is_enrolled in /marketplace
    my_orders = client.get("/api/courses/orders/my", headers=_bearer(2))
    assert my_orders.status_code == 200
    assert any(o["order_code"] == order["order_code"] for o in my_orders.json()["items"])

    mkt_auth = client.get("/api/courses/marketplace/rag_practice", headers=_bearer(2))
    assert mkt_auth.status_code == 200
    assert mkt_auth.json()["is_enrolled"] is True


def test_seller_full_control_sync_and_idor_guards(mkt_app):
    client, _ = mkt_app

    # Non-seller worker blocked
    assert client.post(
        "/api/courses/seller/courses",
        headers=_bearer(2),
        json={"title": "Unauthorized Course", "course_url": "https://example.com"},
    ).status_code == 403

    # Malicious javascript URL blocked
    bad_url_resp = client.post(
        "/api/courses/seller/courses",
        headers=_bearer(3),
        json={"title": "XSS Course Attempt", "course_url": "javascript:alert(1)"},
    )
    assert bad_url_resp.status_code == 400

    # Seller 1 creates & publishes immediately
    create_resp = client.post(
        "/api/courses/seller/courses",
        headers=_bearer(3),
        json={
            "title": "Xây Dựng Agent Chăm Sóc Khách Hàng AI",
            "subtitle": "Tự chủ toàn bộ quy trình bán khóa học",
            "category": "Tự Động Hóa & Agent",
            "level": "Trung cấp",
            "duration": "12 giờ",
            "price": 1000000,
            "original_price": 1500000,
            "outcomes": ["Tự tạo Agent phản hồi trong 3s"],
            "skills": ["AI Agent", "Prompt"],
            "tools": ["Gemini API", "n8n"],
            "syllabus": [{"title": "Module 1", "duration": "2h", "lessons": ["Bài 1", "Bài 2"]}],
            "course_url": "https://example.com/agent-course",
            "status": "published",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["status"] == "published"
    assert created["seller_name"] == "AI Lab One"

    # Immediately visible to users
    pub = client.get("/api/courses/marketplace", params={"q": "Chăm Sóc Khách Hàng AI"})
    assert pub.status_code == 200
    assert any(c["id"] == created["id"] for c in pub.json()["items"])

    # Seller 2 cannot modify or delete Seller 1's course (IDOR)
    assert client.put(
        f"/api/courses/seller/courses/{created['id']}",
        headers=_bearer(4),
        json={"title": "Hacked Title"},
    ).status_code == 403
    assert client.delete(
        f"/api/courses/seller/courses/{created['id']}",
        headers=_bearer(4),
    ).status_code == 403

    # Worker buys Seller 1's course -> Seller 1 sees buyer + commission split on Seller Dashboard
    buy = client.post(
        f"/api/courses/marketplace/{created['id']}/orders",
        headers=_bearer(2),
        json={"buyer_phone": "0911223344"},
    )
    assert buy.status_code == 201

    dash = client.get("/api/courses/seller/dashboard", headers=_bearer(3))
    assert dash.status_code == 200
    djson = dash.json()
    assert djson["stats"]["gross_revenue"] == 1000000
    assert djson["stats"]["platform_commission"] == 150000
    assert djson["stats"]["net_revenue"] == 850000
    assert len(djson["orders"]) == 1
    assert djson["orders"][0]["buyer_email"] == "worker@example.test"

    # Seller pauses course -> hidden from public marketplace, kept in seller & admin views
    pause = client.put(
        f"/api/courses/seller/courses/{created['id']}",
        headers=_bearer(3),
        json={"status": "paused"},
    )
    assert pause.status_code == 200
    assert pause.json()["status"] == "paused"
    assert client.get(f"/api/courses/marketplace/{created['id']}").status_code == 404


def test_admin_commission_config_override_and_settlement_sync(mkt_app):
    client, _ = mkt_app

    # Non-admin blocked from admin endpoints
    assert client.get("/api/courses/admin/overview", headers=_bearer(3)).status_code == 403
    assert client.put(
        "/api/courses/admin/settings",
        headers=_bearer(2),
        json={"default_commission_rate": 10.0},
    ).status_code == 403

    # Admin sets default commission to 20%
    set_resp = client.put(
        "/api/courses/admin/settings",
        headers=_bearer(1),
        json={"default_commission_rate": 20.0},
    )
    assert set_resp.status_code == 200
    assert set_resp.json()["default_commission_rate"] == 20.0

    # Seller creates a course at 2,000,000 VND
    c_resp = client.post(
        "/api/courses/seller/courses",
        headers=_bearer(3),
        json={"title": "LLM Enterprise Bootcamp", "price": 2000000, "course_url": "https://example.com/llm"},
    )
    assert c_resp.status_code == 201
    cid = c_resp.json()["id"]

    # Admin overrides per-course commission to 25% and marks featured
    adm_upd = client.put(
        f"/api/courses/admin/courses/{cid}",
        headers=_bearer(1),
        json={"commission_rate": 25.0, "is_featured": True},
    )
    assert adm_upd.status_code == 200
    assert adm_upd.json()["effective_commission_rate"] == 25.0
    assert adm_upd.json()["is_featured"] is True

    # Guest checkout computes 25% commission = 500,000 VND
    order_resp = client.post(
        f"/api/courses/marketplace/{cid}/orders",
        json={"buyer_name": "Khách Lẻ", "buyer_email": "guest.buyer@example.com"},
    )
    assert order_resp.status_code == 201
    order = order_resp.json()
    assert order["commission_rate"] == 25.0
    assert order["commission_amount"] == 500000
    assert order["seller_net_amount"] == 1500000

    # Admin settles commission on that order -> reflected in both Admin & Seller dashboards
    settle_resp = client.put(
        f"/api/courses/admin/orders/{order['id']}/settle",
        headers=_bearer(1),
        json={"commission_settled": True},
    )
    assert settle_resp.status_code == 200
    assert settle_resp.json()["commission_settled"] is True

    adm_ov = client.get("/api/courses/admin/overview", headers=_bearer(1))
    assert adm_ov.status_code == 200
    ov = adm_ov.json()
    assert ov["default_commission_rate"] == 20.0
    assert ov["stats"]["total_courses"] >= 13
    assert any(r["seller_id"] == 3 and r["settled_commission"] == 500000 for r in ov["seller_breakdown"])

    seller_dash = client.get("/api/courses/seller/dashboard", headers=_bearer(3))
    assert seller_dash.status_code == 200
    assert seller_dash.json()["stats"]["settled_commission"] == 500000


def test_platform_built_in_and_seller_external_courses_coexist(mkt_app):
    client, _ = mkt_app

    # Both built-in platform courses (free) and paid seller courses show together by default
    all_resp = client.get("/api/courses/marketplace")
    assert all_resp.status_code == 200
    body = all_resp.json()
    assert body["platform_count"] >= 3
    assert body["seller_count"] >= 9
    assert any(c["course_source"] == "platform" and len(c["quiz"]) >= 1 for c in body["items"])
    assert any(c["course_source"] == "seller" and c["price"] > 0 for c in body["items"])

    # Filter platform-only vs seller-only
    plat_only = client.get("/api/courses/marketplace", params={"course_source": "platform"}).json()
    assert plat_only["total"] >= 3
    assert all(c["course_source"] == "platform" for c in plat_only["items"])

    seller_only = client.get("/api/courses/marketplace", params={"course_source": "seller"}).json()
    assert seller_only["total"] >= 9
    assert all(c["course_source"] == "seller" for c in seller_only["items"])

    # Seller endpoint always forces course_source="seller" even if client sends "platform"
    s_create = client.post(
        "/api/courses/seller/courses",
        headers=_bearer(3),
        json={
            "course_source": "platform",
            "title": "Seller Paid Course With External Link",
            "price": 750000,
            "course_url": "https://partner-academy.example.com/course-1",
        },
    )
    assert s_create.status_code == 201
    assert s_create.json()["course_source"] == "seller"

    # Admin can self-design a new built-in "platform" course (free with interactive modules + quiz)
    adm_create = client.post(
        "/api/courses/admin/courses",
        headers=_bearer(1),
        json={
            "course_source": "platform",
            "title": "Khóa Tự Thiết Kế Prompt Văn Phòng Free",
            "price": 0,
            "syllabus": [
                {
                    "module": "Module 1",
                    "week": "Tuần 1",
                    "title": "Bài 1: Căn bản Prompt",
                    "duration": "2 giờ",
                    "lectures": ["Công thức RTFC", "Ví dụ thực tế"],
                    "deliverable": "Bộ 5 Prompt cá nhân",
                    "lab": "Lab 1: Viết Prompt tóm tắt báo cáo",
                }
            ],
            "quiz": [
                {
                    "q": "Chữ R trong R-T-F-C là gì?",
                    "options": ["A. Role", "B. Random", "C. Run", "D. Read"],
                    "correct": 0,
                    "explain": "Role xác định vai trò chuyên gia cho AI.",
                }
            ],
        },
    )
    assert adm_create.status_code == 201
    created = adm_create.json()
    assert created["course_source"] == "platform"
    assert created["price"] == 0
    assert len(created["quiz"]) == 1
    assert created["syllabus"][0]["lab"] == "Lab 1: Viết Prompt tóm tắt báo cáo"

    # Also appears alongside all courses on public marketplace
    after = client.get("/api/courses/marketplace").json()
    assert any(c["id"] == created["id"] and c["course_source"] == "platform" for c in after["items"])

