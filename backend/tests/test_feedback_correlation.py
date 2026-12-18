from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.security import AuthenticatedUser, get_current_user
from app.main import app
from app.schemas.common import IncidentUpdateRequest
from app.services.incident_service import IncidentService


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

    def order(self, col: str, desc: bool = False):
        self._order_col = col
        self._order_desc = desc
        return self

    def limit(self, n: int):
        self._limit = n
        return self

    def execute(self):
        rows = self.store.setdefault(self.name, [])
        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                rec = dict(item)
                rec.setdefault("id", f"{self.name}-{len(rows) + 1}")
                rec.setdefault("created_at", datetime.now(timezone.utc).isoformat())
                rows.append(rec)
                inserted.append(dict(rec))
            return SimpleNamespace(data=inserted)

        if self._op == "update":
            updated = []
            for row in rows:
                if all(row.get(col) == val for _, col, val in self._filters):
                    row.update(self._payload)
                    updated.append(dict(row))
            return SimpleNamespace(data=updated)

        matched = [
            dict(r)
            for r in rows
            if all(r.get(col) == val for _, col, val in self._filters)
        ]
        if self._order_col:
            matched.sort(key=lambda r: str(r.get(self._order_col) or ""), reverse=self._order_desc)
        if self._limit is not None:
            matched = matched[: self._limit]
        return SimpleNamespace(data=matched)


class _InMemorySupabase:
    def __init__(self):
        self.store: dict[str, list[dict]] = {
            "ai_recommendations": [{"id": "rec-1", "recommendation": "Check pool"}],
            "ai_recommendation_feedback": [],
            "incident_relationships": [],
        }

    def table(self, name: str):
        return _InMemoryTable(self.store, name)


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


def _incidents_map() -> dict[str, dict]:
    return {
        "inc-a": {
            "id": "inc-a",
            "incident_number": "INC-1001",
            "title": "API timeout on checkout",
            "description": "504 errors during payment authorization",
            "category": "Application",
            "status": "Investigating",
            "configuration_items": {"name": "Core Settlement API"},
        },
        "inc-b": {
            "id": "inc-b",
            "incident_number": "INC-1002",
            "title": "DB pool exhaustion",
            "description": "HikariCP active connections maxed out",
            "category": "Database",
            "status": "Resolved",
            "configuration_items": {"name": "Core Settlement API"},
        },
    }


def test_recommendation_feedback_evaluation_only_and_rbac(monkeypatch):
    sb = _InMemorySupabase()
    monkeypatch.setattr("app.services.ai_service.get_supabase_admin", lambda: sb)
    monkeypatch.setattr("app.services.ai_service.write_audit_log", lambda *_: None)

    client = TestClient(app)

    # Read Only User cannot submit feedback
    app.dependency_overrides[get_current_user] = lambda: _user("Read Only User")
    assert (
        client.post(
            "/api/v1/ai/recommendations/rec-1/feedback",
            json={"feedback_type": "useful", "comment": "Looks right"},
        ).status_code
        == 403
    )

    # Engineer submits all 4 evaluation types with comments
    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer", uid="eng-9")
    for rating in ("useful", "not_useful", "incorrect", "incomplete"):
        resp = client.post(
            "/api/v1/ai/recommendations/rec-1/feedback",
            json={"feedback_type": rating, "comment": f"Comment for {rating}"},
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["feedback_type"] == rating
        assert body["is_evaluation_only"] is True
        assert "evaluation only" in body["evaluation_notice"].lower()

    list_resp = client.get("/api/v1/ai/recommendations/rec-1/feedback")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 4
    app.dependency_overrides.clear()


def test_correlation_prevents_self_links_and_reversed_duplicates_and_tracks_review(monkeypatch):
    sb = _InMemorySupabase()
    inc_map = _incidents_map()
    monkeypatch.setattr("app.services.ai_service.get_supabase_admin", lambda: sb)
    monkeypatch.setattr("app.services.ai_service.IncidentRepository.get_incident", lambda iid: inc_map.get(iid))
    monkeypatch.setattr("app.services.ai_service.write_audit_log", lambda *_: None)

    client = TestClient(app)
    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer", uid="eng-1")

    # Self-link rejected (400)
    self_resp = client.post(
        "/api/v1/ai/correlations",
        json={"incident_id": "inc-a", "related_incident_id": "inc-a", "rationale": "Same incident"},
    )
    assert self_resp.status_code == 400

    # Create valid suggested correlation (A -> B)
    create_resp = client.post(
        "/api/v1/ai/correlations",
        json={
            "incident_id": "inc-a",
            "related_incident_id": "inc-b",
            "rationale": "Shared Core Settlement API timeout signature",
        },
    )
    assert create_resp.status_code == 201
    rel_id = create_resp.json()["id"]
    assert create_resp.json()["verification_status"] == "suggested"
    assert create_resp.json()["created_by"] == "eng-1"

    # Duplicate reversed relationship (B -> A) rejected (409)
    rev_resp = client.post(
        "/api/v1/ai/correlations",
        json={
            "incident_id": "inc-b",
            "related_incident_id": "inc-a",
            "rationale": "Reversed duplicate",
        },
    )
    assert rev_resp.status_code == 409

    # Confirm relationship -> sets reviewed_by, reviewed_at, and rationale
    app.dependency_overrides[get_current_user] = lambda: _user("IT Manager", uid="mgr-2")
    confirm_resp = client.patch(
        f"/api/v1/ai/correlations/{rel_id}",
        json={"verification_status": "confirmed", "rationale": "Confirmed shared DB pool root cause."},
    )
    assert confirm_resp.status_code == 200
    confirmed = confirm_resp.json()
    assert confirmed["verification_status"] == "confirmed"
    assert confirmed["reviewed_by"] == "mgr-2"
    assert confirmed["reviewed_at"] is not None

    # Read Only User cannot review correlations
    app.dependency_overrides[get_current_user] = lambda: _user("Read Only User", uid="ro-1")
    assert (
        client.patch(
            f"/api/v1/ai/correlations/{rel_id}",
            json={"verification_status": "rejected"},
        ).status_code
        == 403
    )

    app.dependency_overrides.clear()


def test_only_explicit_resolution_verification_triggers_embedding_refresh(monkeypatch):
    inc_a = _incidents_map()["inc-a"]
    monkeypatch.setattr("app.services.incident_service.IncidentRepository.get_incident", lambda _id: inc_a)
    monkeypatch.setattr(
        "app.services.incident_service.IncidentRepository.update_incident",
        lambda _id, updates: {**inc_a, **updates},
    )
    monkeypatch.setattr("app.services.incident_service.write_audit_log", lambda *_: None)
    monkeypatch.setattr("app.services.incident_service.get_supabase_admin", lambda: object())

    with patch("app.services.incident_service.EmbeddingService.upsert_incident_embedding") as mock_upsert:
        # 1. Changing status to Resolved alone must NOT verify or refresh verified embedding
        IncidentService.update_incident(
            "inc-a",
            IncidentUpdateRequest(status="Resolved"),
            _user("IT Manager", uid="mgr-1"),
        )
        mock_upsert.assert_not_called()

        # 2. Explicit resolution verification DOES refresh embedding for future retrieval
        monkeypatch.setattr(
            "app.services.incident_service.InvestigationRepository.verify_resolution",
            lambda res_id, payload: {
                "id": res_id,
                "incident_id": "inc-a",
                "root_cause": "HikariCP pool limit",
                "resolution_description": "Increased maxPoolSize to 64",
                **payload,
            },
        )
        verified = IncidentService.verify_resolution("res-1", _user("IT Manager", uid="mgr-1"))
        assert verified["is_verified"] is True
        mock_upsert.assert_called_once()
        _, kwargs = mock_upsert.call_args
        assert kwargs["verified_resolution"]["is_verified"] is True
