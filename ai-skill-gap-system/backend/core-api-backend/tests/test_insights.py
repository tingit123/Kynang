"""
Live Insights & Documents API integration tests (V3 replacement for legacy call_llm_insight_analyzer suite).
Tests actual `src.modules.insights.router` endpoints:
- /api/insights/chat (validation, DB-unavailable honest fallback, grounded response, no PII leak)
- /api/insights/cv (428 consent enforcement, period/input validation) & /api/insights/cv/forget
- /api/insights/documents (list, 4-industry preview/download, path traversal & So_Lieu_Bieu_do blocking)
"""
from __future__ import annotations

import pytest
from sqlalchemy.exc import OperationalError

from test_evidence import system, auth
from src.modules.insights import router as insights_mod


@pytest.fixture
def insights_client(system):
    client, db = system
    client.app.include_router(insights_mod.router, prefix="/api/insights")
    return client, db


def test_chat_input_validation_bounds(insights_client):
    client, _ = insights_client
    assert client.post("/api/insights/chat", json={"message": ""}).status_code == 422
    assert client.post("/api/insights/chat", json={"message": "x" * 2001}).status_code == 422


def test_chat_db_unavailable_returns_honest_insufficient_not_fake_numbers(insights_client, monkeypatch):
    client, _ = insights_client

    def _db_down(*args, **kwargs):
        raise OperationalError("SELECT 1", {}, Exception("simulated db down"))

    monkeypatch.setattr(insights_mod, "chat", _db_down)
    resp = client.post("/api/insights/chat", json={"message": "Kỹ năng IT nào thiếu nhất năm 2026?"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["data_status"] == "insufficient"
    assert body["evidence"] == []
    assert body["ai_engine"] == "Live Analytics — unavailable"
    assert body["conversation_id"]
    assert "cv_snapshot_text" not in resp.text


def test_chat_grounded_response_and_authenticated_user(insights_client, monkeypatch):
    client, db = insights_client
    from src.models.recruitment_process import ApplicationProcessEvent

    before_events = db.query(ApplicationProcessEvent).count()

    def _grounded_stub(message, ctx, conv_ctx):
        return {
            "answer": "Dữ liệu MySQL ghi nhận Python là kỹ năng có nhu cầu cao tại nhóm IT.",
            "data_status": "sufficient",
            "evidence": [{"source": "mysql_live", "metric": "demand_pct", "value": 60.0}],
            "limitations": [],
            "ai_engine": "Live Analytics — deterministic",
        }

    monkeypatch.setattr(insights_mod, "chat", _grounded_stub)
    resp = client.post(
        "/api/insights/chat",
        headers=auth(1),
        json={"message": "Python có nhu cầu thế nào?", "context": {"industry": "IT", "period": "2026_ALL"}},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["data_status"] == "sufficient"
    assert "Python" in body["answer"]
    assert "user3@demo.local" not in resp.text
    assert db.query(ApplicationProcessEvent).count() == before_events


def test_cv_chat_endpoint_enforces_consent_and_period_validation(insights_client):
    client, _ = insights_client
    # Without explicit allow_external_llm=True -> 428 Precondition Required
    r_no_consent = client.post(
        "/api/insights/cv",
        files={"file": ("cv.txt", b"Python FastAPI SQL developer", "text/plain")},
        data={"allow_external_llm": "false"},
    )
    assert r_no_consent.status_code == 428

    # Invalid period -> 422
    r_bad_period = client.post(
        "/api/insights/cv",
        files={"file": ("cv.txt", b"Python FastAPI SQL developer", "text/plain")},
        data={"allow_external_llm": "true", "period": "2099_Q9"},
    )
    assert r_bad_period.status_code == 422


def test_cv_forget_session_endpoint(insights_client):
    client, _ = insights_client
    resp = client.post("/api/insights/cv/forget", json={"cv_session_token": "a" * 32})
    assert resp.status_code == 200
    assert resp.json() == {"forgotten": True}


def test_list_industry_documents(insights_client):
    client, _ = insights_client
    resp = client.get("/api/insights/documents")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "success"
    assert body["total"] >= 4


@pytest.mark.parametrize("key", ["it", "logistics", "tourism", "finance"])
def test_industry_documents_download_and_preview(insights_client, key):
    client, _ = insights_client
    preview = client.get(f"/api/insights/documents/{key}/preview")
    assert preview.status_code == 200
    assert preview.json()["document"]["filename"].endswith(".docx")
    download = client.get(f"/api/insights/documents/{key}/download")
    assert download.status_code == 200 and download.content.startswith(b"PK")
    assert "wordprocessingml" in download.headers["content-type"]


@pytest.mark.parametrize("bad_key", ["unknown", "secrets.env", "..%2F..%2F.env", "So_Lieu_Bieu_do.docx", "so_lieu_bieu_do"])
def test_document_registry_rejects_unknown_traversal_and_blocked_files(insights_client, bad_key):
    client, _ = insights_client
    assert client.get(f"/api/insights/documents/{bad_key}/download").status_code in (403, 404)
