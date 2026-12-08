"""
Unit tests for AI NLP Worker GapAnalyzer (KG-AI-002):
- Sends X-AI-Worker-Token header
- Never reports success when PUT returns 401/403/500
- Skips when token is missing
"""
from __future__ import annotations

import importlib.util
from pathlib import Path
from types import SimpleNamespace


def _load_gap_analyzer():
    path = Path(__file__).resolve().parents[2] / "ai-nlp-worker" / "src" / "gap_analyzer.py"
    spec = importlib.util.spec_from_file_location("ai_nlp_worker_gap_analyzer", path)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


def test_gap_analyzer_skips_without_worker_token(monkeypatch):
    mod = _load_gap_analyzer()
    monkeypatch.delenv("AI_WORKER_API_TOKEN", raising=False)
    called = {"get": 0}
    monkeypatch.setattr(mod.requests, "get", lambda *a, **kw: called.__setitem__("get", called["get"] + 1))
    analyzer = mod.GapAnalyzer(api_url="http://core-api:8000", worker_token="")
    summary = analyzer.calculate_and_update_gap()
    assert called["get"] == 0
    assert summary == {"checked": 0, "updated": 0, "skipped": 0, "failed": 0}


def test_gap_analyzer_handles_non_2xx_and_sends_token(monkeypatch):
    mod = _load_gap_analyzer()
    seen_headers = []

    def fake_get(url, **kwargs):
        return SimpleNamespace(
            status_code=200,
            raise_for_status=lambda: None,
            json=lambda: [
                {"id": 1, "skill_name": "Python", "demand_pct": 80.0, "supply_pct": 30.0, "gap_pct": 10.0},
                {"id": 2, "skill_name": "SQL", "demand_pct": 70.0, "supply_pct": 40.0, "gap_pct": 30.0},
            ],
        )

    def fake_put(url, json=None, headers=None, **kwargs):
        seen_headers.append(headers or {})
        return SimpleNamespace(status_code=403)

    monkeypatch.setattr(mod.requests, "get", fake_get)
    monkeypatch.setattr(mod.requests, "put", fake_put)

    analyzer = mod.GapAnalyzer(api_url="http://core-api:8000", worker_token="test-worker-token", max_retries=0)
    summary = analyzer.calculate_and_update_gap()
    assert summary["updated"] == 0
    assert summary["failed"] == 1
    assert seen_headers[0]["X-AI-Worker-Token"] == "test-worker-token"


def test_gap_analyzer_updates_on_200(monkeypatch):
    mod = _load_gap_analyzer()

    def fake_get(url, **kwargs):
        return SimpleNamespace(
            status_code=200,
            raise_for_status=lambda: None,
            json=lambda: [
                {"id": 1, "skill_name": "Python", "demand_pct": 80.0, "supply_pct": 30.0, "gap_pct": 10.0},
            ],
        )

    def fake_put(url, json=None, headers=None, **kwargs):
        assert json == {"gap_pct": 50.0}
        assert headers["X-AI-Worker-Token"] == "tok-123"
        return SimpleNamespace(status_code=200)

    monkeypatch.setattr(mod.requests, "get", fake_get)
    monkeypatch.setattr(mod.requests, "put", fake_put)

    analyzer = mod.GapAnalyzer(api_url="http://core-api:8000", worker_token="tok-123", max_retries=0)
    summary = analyzer.calculate_and_update_gap()
    assert summary == {"checked": 1, "updated": 1, "skipped": 0, "failed": 0}
