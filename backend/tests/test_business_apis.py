from fastapi.testclient import TestClient

from app.core.security import AuthenticatedUser, get_current_user
from app.main import app


def _user(role_name: str, user_id: str = "usr-1") -> AuthenticatedUser:
    return AuthenticatedUser(
        id=user_id,
        email="eng@meridianbank.internal",
        full_name="Maya Patel",
        role_id="role-1",
        role_name=role_name,
        department="Data Platforms",
        is_active=True,
    )


def test_list_incidents_paginated_and_filtered(monkeypatch) -> None:
    sample_rows = [
        {"id": "1", "incident_number": "INC-0042", "title": "Gateway spike", "description": "504 errors", "severity": "Critical", "status": "Investigating"},
        {"id": "2", "incident_number": "INC-0041", "title": "Replica lag", "description": "WAL delay", "severity": "Critical", "status": "Investigating"},
        {"id": "3", "incident_number": "INC-0040", "title": "SSO timeout", "description": "ADFS token", "severity": "High", "status": "Open"},
    ]
    monkeypatch.setattr("app.api.v1.incidents.IncidentRepository.list_incidents", lambda **_: sample_rows)
    app.dependency_overrides[get_current_user] = lambda: _user("Read Only User")
    client = TestClient(app)

    resp = client.get("/api/v1/incidents?page=1&page_size=2&sort_by=created_at&sort_dir=desc")
    app.dependency_overrides.clear()
    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 3
    assert body["total_pages"] == 2
    assert len(body["items"]) == 2


def test_create_incident_derives_reporter_and_audits(monkeypatch) -> None:
    captured: dict = {}
    audit_calls: list = []

    monkeypatch.setattr(
        "app.services.incident_service.IncidentRepository.get_configuration_item",
        lambda ci_id: {"id": ci_id, "name": "Core Settlement API"},
    )

    def fake_create(payload: dict) -> dict:
        captured.update(payload)
        return {"id": "inc-new", "incident_number": "INC-0043", **payload}

    monkeypatch.setattr("app.services.incident_service.IncidentRepository.create_incident", fake_create)
    monkeypatch.setattr(
        "app.services.incident_service.write_audit_log",
        lambda uid, act, etype, eid: audit_calls.append((uid, act, etype, eid)),
    )

    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer", user_id="usr-token-99")
    client = TestClient(app)
    resp = client.post(
        "/api/v1/incidents",
        json={
            "title": "Payment gateway timeout",
            "description": "Branch tellers receiving HTTP 504 timeouts during clearing.",
            "category": "Application",
            "severity": "Critical",
            "configuration_item_id": "ci-1",
        },
    )
    app.dependency_overrides.clear()
    assert resp.status_code == 201
    assert captured["reported_by"] == "usr-token-99"
    assert captured["priority"] == "P1"
    assert len(audit_calls) == 1


def test_create_incident_invalid_ci_fk_returns_400(monkeypatch) -> None:
    monkeypatch.setattr("app.services.incident_service.IncidentRepository.get_configuration_item", lambda _: None)
    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer")
    client = TestClient(app)
    resp = client.post(
        "/api/v1/incidents",
        json={
            "title": "Bad CI incident",
            "description": "Testing invalid configuration item foreign key.",
            "category": "Application",
            "severity": "High",
            "configuration_item_id": "nonexistent-ci",
        },
    )
    app.dependency_overrides.clear()
    assert resp.status_code == 400


def test_update_incident_enforces_status_transitions_and_assignee_fk(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.incident_service.IncidentRepository.get_incident",
        lambda _: {"id": "inc-1", "status": "Open"},
    )
    monkeypatch.setattr("app.services.incident_service.UserRepository.get_profile_by_id", lambda _: None)
    app.dependency_overrides[get_current_user] = lambda: _user("IT Manager")
    client = TestClient(app)

    # Invalid transition Open -> Closed (must be Resolved first)
    r_bad_status = client.patch("/api/v1/incidents/inc-1", json={"status": "Closed"})
    assert r_bad_status.status_code == 400

    # Invalid assignee FK
    r_bad_assignee = client.patch("/api/v1/incidents/inc-1", json={"assigned_to": "missing-user"})
    assert r_bad_assignee.status_code == 400
    app.dependency_overrides.clear()


def test_investigation_and_resolution_verification_flow(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.incident_service.IncidentRepository.get_incident",
        lambda _: {"id": "inc-1", "status": "Investigating"},
    )
    monkeypatch.setattr(
        "app.services.incident_service.InvestigationRepository.create_investigation",
        lambda payload: {"id": "inv-1", **payload},
    )
    monkeypatch.setattr("app.services.incident_service.InvestigationRepository.list_resolutions", lambda _: [])
    monkeypatch.setattr(
        "app.services.incident_service.InvestigationRepository.create_resolution",
        lambda payload: {"id": "res-1", **payload},
    )
    monkeypatch.setattr("app.services.incident_service.IncidentRepository.update_incident", lambda *_: {})
    monkeypatch.setattr(
        "app.services.incident_service.InvestigationRepository.verify_resolution",
        lambda rid, updates: {"id": rid, **updates},
    )
    monkeypatch.setattr("app.services.incident_service.write_audit_log", lambda *_: None)

    client = TestClient(app)
    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer", user_id="eng-1")
    r_inv = client.post(
        "/api/v1/incidents/inc-1/investigations",
        json={"findings": "Pool saturated at 32/32", "actions_taken": "Captured thread dump"},
    )
    assert r_inv.status_code == 201
    assert r_inv.json()["investigator_id"] == "eng-1"

    r_res = client.post(
        "/api/v1/incidents/inc-1/resolutions",
        json={
            "root_cause": "HikariCP pool exhaustion",
            "resolution_description": "Increased maxPoolSize to 64",
            "is_workaround": False,
            "is_verified": False,
        },
    )
    assert r_res.status_code == 201

    app.dependency_overrides[get_current_user] = lambda: _user("IT Manager", user_id="mgr-1")
    r_ver = client.post("/api/v1/resolutions/res-1/verify")
    app.dependency_overrides.clear()
    assert r_ver.status_code == 200
    assert r_ver.json()["verified_by"] == "mgr-1"


def test_database_error_returns_safe_503(monkeypatch) -> None:
    class FakePostgrestAPIError(Exception):
        pass

    def boom(**_):
        raise FakePostgrestAPIError("internal connection string detail")

    monkeypatch.setattr("app.api.v1.incidents.IncidentRepository.list_incidents", boom)
    app.dependency_overrides[get_current_user] = lambda: _user("Read Only User")
    client = TestClient(app, raise_server_exceptions=False)
    resp = client.get("/api/v1/incidents")
    app.dependency_overrides.clear()
    assert resp.status_code == 503
    assert "connection string" not in resp.text
    assert resp.json()["error"]["code"] == "database_error"
