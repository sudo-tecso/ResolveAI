from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from ai_engine.rag import PROMPT_VERSION, RETRIEVAL_VERSION, StructuredAIAnalysis
from app.core.security import AuthenticatedUser, get_current_user
from app.main import app
from app.services.ai_service import AIService
from app.workers.ai_worker import DurableAIWorker


class _InMemoryTable:
    def __init__(self, store: dict[str, list[dict]], name: str):
        self.store = store
        self.name = name
        self._op = "select"
        self._payload = None
        self._filters: list[tuple[str, str, object]] = []
        self._order_col: str | None = None
        self._order_desc: bool = False
        self._limit: int | None = None

    def select(self, *_args):
        self._op = "select"
        return self

    def insert(self, payload):
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload):
        self._op = "update"
        self._payload = payload
        return self

    def eq(self, col: str, val):
        self._filters.append(("eq", col, val))
        return self

    def in_(self, col: str, vals):
        self._filters.append(("in", col, list(vals)))
        return self

    def order(self, col: str, desc: bool = False):
        self._order_col = col
        self._order_desc = desc
        return self

    def limit(self, n: int):
        self._limit = n
        return self

    def _matches(self, row: dict) -> bool:
        for kind, col, val in self._filters:
            if kind == "eq" and row.get(col) != val:
                return False
            if kind == "in" and row.get(col) not in val:
                return False
        return True

    def execute(self):
        rows = self.store.setdefault(self.name, [])
        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                rec = dict(item)
                rec.setdefault("id", f"{self.name}-{len(rows) + 1}")
                rec.setdefault("created_at", datetime.now(timezone.utc).isoformat())
                # Simulate uq_ai_jobs_one_active_per_incident
                if self.name == "ai_analysis_jobs" and rec.get("status") in ("queued", "running"):
                    if any(
                        r.get("incident_id") == rec.get("incident_id")
                        and r.get("status") in ("queued", "running")
                        for r in rows
                    ):
                        raise Exception("23505 duplicate key violates uq_ai_jobs_one_active_per_incident")
                rows.append(rec)
                inserted.append(dict(rec))
            return SimpleNamespace(data=inserted)

        if self._op == "update":
            updated = []
            for row in rows:
                if self._matches(row):
                    row.update(self._payload)
                    updated.append(dict(row))
            return SimpleNamespace(data=updated)

        matched = [dict(r) for r in rows if self._matches(r)]
        if self._order_col:
            matched.sort(key=lambda r: str(r.get(self._order_col) or ""), reverse=self._order_desc)
        if self._limit is not None:
            matched = matched[: self._limit]
        return SimpleNamespace(data=matched)


class _InMemorySupabase:
    def __init__(self):
        self.store: dict[str, list[dict]] = {
            "ai_analysis_jobs": [],
            "ai_analyses": [],
            "ai_recommendations": [],
            "ai_analysis_sources": [],
        }

    def table(self, name: str):
        return _InMemoryTable(self.store, name)

    def rpc(self, *_args, **_kwargs):
        raise RuntimeError("RPC unavailable in unit test; exercise Python fallback")


def _sample_incident() -> dict:
    return {
        "id": "inc-100",
        "incident_number": "INC-0100",
        "title": "Payment gateway 504",
        "description": "Timeouts during card settlement",
        "category": "Application",
        "severity": "High",
        "priority": "High",
        "configuration_items": {"name": "Core Settlement API"},
    }


def _user(role: str = "IT Support Engineer", uid: str = "user-1") -> AuthenticatedUser:
    return AuthenticatedUser(
        id=uid,
        email="eng@resolveai.local",
        full_name="Engineer",
        role_id="role-1",
        role_name=role,
        department="Core Infrastructure",
        is_active=True,
    )


def test_incident_creation_succeeds_even_if_ollama_offline(monkeypatch):
    sb = _InMemorySupabase()
    monkeypatch.setattr("app.services.incident_service.IncidentRepository.get_configuration_item", lambda _: {"id": "ci-1"})
    monkeypatch.setattr(
        "app.services.incident_service.IncidentRepository.create_incident",
        lambda p: {"id": "inc-offline-1", "incident_number": "INC-0201", **p},
    )
    monkeypatch.setattr("app.services.incident_service.write_audit_log", lambda *_: None)
    monkeypatch.setattr("app.services.ai_service.get_supabase_admin", lambda: sb)
    monkeypatch.setattr("app.services.ai_service.IncidentRepository.get_incident", lambda _: _sample_incident())
    monkeypatch.setattr("app.services.ai_service.index_incident_embedding", lambda **_k: None)
    monkeypatch.setattr("app.services.ai_service.RetrievalService.search_similar_incidents", lambda **_k: [])

    def offline_rag(*_a, **_k):
        raise httpx.ConnectError("Connection refused to http://localhost:11434/api/chat")

    monkeypatch.setattr("app.services.ai_service.run_rag_analysis", offline_rag)

    app.dependency_overrides[get_current_user] = lambda: _user()
    client = TestClient(app)
    resp = client.post(
        "/api/v1/incidents",
        json={
            "title": "Checkout timeout",
            "description": "Users see 504 gateway timeout when paying.",
            "category": "Application",
            "severity": "High",
            "configuration_item_id": "ci-1",
        },
    )
    app.dependency_overrides.clear()

    assert resp.status_code == 201
    assert len(sb.store["ai_analysis_jobs"]) == 1
    job = sb.store["ai_analysis_jobs"][0]
    # Background task ran and hit offline Ollama -> safely re-queued for retry
    assert job["status"] == "queued"
    assert job["attempt_count"] == 1
    assert job["last_error_code"] == "ollama_unavailable"
    assert "11434" not in job["error_message"]
    assert job["next_retry_at"] is not None


def test_outage_retries_until_max_attempts_then_fails_safely(monkeypatch):
    sb = _InMemorySupabase()
    monkeypatch.setattr("app.services.ai_service.get_supabase_admin", lambda: sb)
    monkeypatch.setattr("app.workers.ai_worker.get_supabase_admin", lambda: sb)
    monkeypatch.setattr("app.services.ai_service.IncidentRepository.get_incident", lambda _: _sample_incident())
    monkeypatch.setattr("app.services.ai_service.index_incident_embedding", lambda **_k: None)
    monkeypatch.setattr("app.services.ai_service.RetrievalService.search_similar_incidents", lambda **_k: [])
    monkeypatch.setattr(
        "app.services.ai_service.run_rag_analysis",
        lambda *_a, **_k: (_ for _ in ()).throw(httpx.ConnectError("Ollama down at http://10.0.0.5:11434")),
    )

    job = AIService.enqueue_analysis_job("inc-100", "user-1", trigger_type="auto_on_create")
    worker = DurableAIWorker(worker_id="worker-test-1")

    # Attempt 1 -> re-queued with backoff
    assert worker.run_once() is True
    j1 = sb.store["ai_analysis_jobs"][0]
    assert j1["status"] == "queued"
    assert j1["attempt_count"] == 1

    # Simulate backoff elapsed for attempt 2 -> re-queued
    j1["next_retry_at"] = (datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat()
    assert worker.run_once() is True
    assert j1["status"] == "queued"
    assert j1["attempt_count"] == 2

    # Simulate backoff elapsed for attempt 3 (max_attempts=3) -> failed permanently
    j1["next_retry_at"] = (datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat()
    assert worker.run_once() is True
    assert j1["status"] == "failed"
    assert j1["attempt_count"] == 3
    assert j1["completed_at"] is not None
    assert j1["last_error_code"] == "ollama_unavailable"
    assert "10.0.0.5" not in j1["error_message"]


def test_worker_restart_recovers_stale_running_job_and_succeeds(monkeypatch):
    sb = _InMemorySupabase()
    stale_hb = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
    sb.store["ai_analysis_jobs"].append(
        {
            "id": "job-stale-1",
            "incident_id": "inc-100",
            "status": "running",
            "attempt_count": 1,
            "max_attempts": 3,
            "heartbeat_at": stale_hb,
            "started_at": stale_hb,
            "created_at": stale_hb,
            "worker_id": "crashed-worker",
        }
    )

    monkeypatch.setattr("app.services.ai_service.get_supabase_admin", lambda: sb)
    monkeypatch.setattr("app.workers.ai_worker.get_supabase_admin", lambda: sb)
    monkeypatch.setattr("app.services.ai_service.IncidentRepository.get_incident", lambda _: _sample_incident())
    monkeypatch.setattr("app.services.ai_service.index_incident_embedding", lambda **_k: None)
    monkeypatch.setattr("app.services.ai_service.RetrievalService.search_similar_incidents", lambda **_k: [])

    fake_analysis = StructuredAIAnalysis(
        incident_summary="Recovered analysis after restart.",
        observed_symptoms=["504 timeout"],
        limitations="No prior matches.",
        confidence_level="low",
        insufficient_evidence=True,
    )
    monkeypatch.setattr(
        "app.services.ai_service.run_rag_analysis",
        lambda *_a, **_k: (
            fake_analysis,
            {"model_name": "gemma4:e4b", "prompt_version": PROMPT_VERSION, "retrieval_version": RETRIEVAL_VERSION},
        ),
    )

    restarted_worker = DurableAIWorker(worker_id="restarted-worker-2")
    assert restarted_worker.run_once() is True

    job = sb.store["ai_analysis_jobs"][0]
    assert job["status"] == "succeeded"
    assert job["attempt_count"] == 2
    assert job["worker_id"] == "restarted-worker-2"
    assert job["completed_at"] is not None
    assert len(sb.store["ai_analyses"]) == 1


def test_duplicate_active_jobs_prevented_and_succeeded_job_idempotent(monkeypatch):
    sb = _InMemorySupabase()
    monkeypatch.setattr("app.services.ai_service.get_supabase_admin", lambda: sb)

    first = AIService.enqueue_analysis_job("inc-100", "user-1", trigger_type="auto_on_create")
    second = AIService.enqueue_analysis_job("inc-100", "user-2", trigger_type="manual_retry")

    assert first["deduplicated"] is False
    assert second["deduplicated"] is True
    assert second["id"] == first["id"]
    assert len(sb.store["ai_analysis_jobs"]) == 1

    # Already succeeded job must not re-execute
    sb.store["ai_analysis_jobs"][0]["status"] = "succeeded"
    with patch("app.services.ai_service.IncidentRepository.get_incident") as mock_get:
        AIService.execute_analysis_job(first["id"], "inc-100")
        mock_get.assert_not_called()


def test_reanalysis_permissions_cooldown_and_job_status_endpoints(monkeypatch):
    sb = _InMemorySupabase()
    monkeypatch.setattr("app.services.ai_service.get_supabase_admin", lambda: sb)
    monkeypatch.setattr("app.services.ai_service.IncidentRepository.get_incident", lambda _: _sample_incident())
    monkeypatch.setattr("app.api.v1.ai.IncidentRepository.get_incident", lambda _: _sample_incident())
    monkeypatch.setattr("app.api.v1.ai.write_audit_log", lambda *_: None)
    monkeypatch.setattr("app.api.v1.ai.AIService.execute_analysis_job", lambda *_a, **_k: None)

    client = TestClient(app)

    # Read Only User forbidden from reanalyze
    app.dependency_overrides[get_current_user] = lambda: _user("Read Only User")
    assert client.post("/api/v1/ai/reanalyze/inc-100").status_code == 403

    # Engineer triggers reanalysis -> 202 Accepted
    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer")
    r1 = client.post("/api/v1/ai/reanalyze/inc-100")
    assert r1.status_code == 202
    job_id = r1.json()["id"]

    # Job status & incident job list endpoints
    status_resp = client.get(f"/api/v1/ai/jobs/{job_id}")
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "queued"

    list_resp = client.get("/api/v1/ai/incidents/inc-100/jobs")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1

    # Simulate job succeeded just now -> immediate reanalysis hits 429 cooldown
    sb.store["ai_analysis_jobs"][0]["status"] = "succeeded"
    sb.store["ai_analysis_jobs"][0]["completed_at"] = datetime.now(timezone.utc).isoformat()
    r2 = client.post("/api/v1/ai/reanalyze/inc-100")
    assert r2.status_code == 429
    assert "Retry-After" in r2.headers

    app.dependency_overrides.clear()
