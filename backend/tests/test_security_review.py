from fastapi.testclient import TestClient

from app.core.security import AuthenticatedUser, get_current_user
from app.main import app


def _user(role_name: str, user_id: str = "jwt-user-1") -> AuthenticatedUser:
    return AuthenticatedUser(
        id=user_id,
        email="tester@meridianbank.internal",
        full_name="Security Tester",
        role_id="role-1",
        role_name=role_name,
        department="Core Infrastructure",
        is_active=True,
    )


def test_readonly_user_blocked_from_all_mutations_and_sensitive_reads() -> None:
    app.dependency_overrides[get_current_user] = lambda: _user("Read Only User")
    client = TestClient(app)

    assert client.post("/api/v1/incidents", json={"title": "x", "description": "long enough desc", "category": "Application", "severity": "Low"}).status_code == 403
    assert client.patch("/api/v1/incidents/inc-1", json={"status": "Investigating"}).status_code == 403
    assert client.post("/api/v1/incidents/inc-1/investigations", json={"findings": "test"}).status_code == 403
    assert client.post("/api/v1/incidents/inc-1/resolutions", json={"root_cause": "rc", "resolution_description": "rd"}).status_code == 403
    assert client.post("/api/v1/resolutions/res-1/verify").status_code == 403
    assert client.post("/api/v1/users", json={"full_name": "A B", "email": "a@b.com", "temporary_password": "Password123!", "role_id": "r1"}).status_code == 403
    assert client.patch("/api/v1/users/u1", json={"is_active": False}).status_code == 403
    assert client.get("/api/v1/audit-logs").status_code == 403
    assert client.get("/api/v1/users").status_code == 403

    app.dependency_overrides.clear()


def test_forged_identity_fields_ignored_in_favor_of_jwt(monkeypatch) -> None:
    captured_inc: dict = {}
    captured_inv: dict = {}

    monkeypatch.setattr("app.services.incident_service.IncidentRepository.get_configuration_item", lambda _: {"id": "ci-1"})
    monkeypatch.setattr("app.services.incident_service.IncidentRepository.get_incident", lambda _: {"id": "inc-1", "status": "Open"})
    monkeypatch.setattr("app.services.incident_service.write_audit_log", lambda *_: None)

    def fake_create_inc(payload: dict) -> dict:
        captured_inc.update(payload)
        return {"id": "inc-1", "incident_number": "INC-0099", **payload}

    def fake_create_inv(payload: dict) -> dict:
        captured_inv.update(payload)
        return {"id": "inv-1", **payload}

    monkeypatch.setattr("app.services.incident_service.IncidentRepository.create_incident", fake_create_inc)
    monkeypatch.setattr("app.services.incident_service.InvestigationRepository.create_investigation", fake_create_inv)

    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer", user_id="verified-jwt-uid")
    client = TestClient(app)

    r1 = client.post(
        "/api/v1/incidents",
        json={
            "title": "Forged reporter test",
            "description": "Attempting to spoof reported_by field.",
            "category": "Application",
            "severity": "Medium",
            "reported_by": "spoofed-admin-id",
        },
    )
    assert r1.status_code == 201
    assert captured_inc["reported_by"] == "verified-jwt-uid"

    r2 = client.post(
        "/api/v1/incidents/inc-1/investigations",
        json={
            "findings": "Spoof attempt test",
            "investigator_id": "spoofed-admin-id",
        },
    )
    assert r2.status_code == 201
    assert captured_inv["investigator_id"] == "verified-jwt-uid"
    app.dependency_overrides.clear()


def test_sort_by_allowlist_blocks_injection() -> None:
    app.dependency_overrides[get_current_user] = lambda: _user("Read Only User")
    client = TestClient(app)
    resp = client.get("/api/v1/incidents?sort_by=created_at;DROP TABLE incidents")
    app.dependency_overrides.clear()
    assert resp.status_code == 422


def test_cors_blocks_unconfigured_origin() -> None:
    client = TestClient(app)
    resp = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://evil-attacker.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.headers.get("access-control-allow-origin") != "https://evil-attacker.example"


def test_closed_incident_reopen_restricted_to_manager_or_admin(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.incident_service.IncidentRepository.get_incident",
        lambda _: {"id": "inc-closed", "status": "Closed"},
    )
    monkeypatch.setattr(
        "app.services.incident_service.IncidentRepository.update_incident",
        lambda iid, updates: {"id": iid, **updates},
    )
    monkeypatch.setattr("app.services.incident_service.write_audit_log", lambda *_: None)

    client = TestClient(app)
    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer")
    r_eng = client.patch("/api/v1/incidents/inc-closed", json={"status": "Investigating"})
    assert r_eng.status_code == 403

    app.dependency_overrides[get_current_user] = lambda: _user("IT Manager")
    r_mgr = client.patch("/api/v1/incidents/inc-closed", json={"status": "Investigating"})
    app.dependency_overrides.clear()
    assert r_mgr.status_code == 200
