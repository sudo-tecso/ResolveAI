from datetime import datetime, timedelta, timezone

import jwt
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.permissions import Permission, has_permission
from app.core.security import AuthenticatedUser, get_current_user
from app.main import app


def _make_user(role_name: str) -> AuthenticatedUser:
    return AuthenticatedUser(
        id="00000000-0000-0000-0000-000000000001",
        email="user@meridianbank.internal",
        full_name="Test User",
        role_id="00000000-0000-0000-0000-000000000010",
        role_name=role_name,
        department="IT Operations",
        is_active=True,
    )


def test_health_endpoint_degrades_gracefully_without_supabase(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.main.check_supabase_health",
        lambda: (False, "Supabase credentials not configured"),
    )
    client = TestClient(app)
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "degraded"


def test_unauthenticated_requests_rejected() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    assert client.get("/api/v1/incidents").status_code == 401
    assert client.post("/api/v1/incidents", json={}).status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401


def test_invalid_and_expired_jwt_tokens_rejected(monkeypatch) -> None:
    secret = "unit-test-jwt-secret-at-least-32-bytes-long"
    monkeypatch.setattr(
        "app.core.security.get_settings",
        lambda: Settings(_env_file=None, supabase_jwt_secret=secret),
    )
    app.dependency_overrides.clear()
    client = TestClient(app)

    # Malformed token
    resp_bad = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert resp_bad.status_code == 401
    assert "Invalid" in resp_bad.json()["detail"]

    # Expired token
    expired_token = jwt.encode(
        {
            "sub": "00000000-0000-0000-0000-000000000001",
            "aud": "authenticated",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        secret,
        algorithm="HS256",
    )
    resp_exp = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_token}"}
    )
    assert resp_exp.status_code == 401
    assert "expired" in resp_exp.json()["detail"].lower()


def test_permission_matrix_roles() -> None:
    assert has_permission("Administrator", Permission.USER_MANAGE)
    assert has_permission("IT Manager", Permission.RESOLUTION_VERIFY)
    assert not has_permission("IT Manager", Permission.USER_MANAGE)
    assert has_permission("IT Support Engineer", Permission.INCIDENT_CREATE)
    assert not has_permission("IT Support Engineer", Permission.RESOLUTION_VERIFY)
    assert has_permission("Specialist", Permission.INVESTIGATION_CREATE)
    assert not has_permission("Specialist", Permission.RESOLUTION_VERIFY)
    assert has_permission("Read Only User", Permission.INCIDENT_READ)
    assert not has_permission("Read Only User", Permission.INCIDENT_CREATE)


def test_readonly_user_cannot_create_incident() -> None:
    app.dependency_overrides[get_current_user] = lambda: _make_user("Read Only User")
    client = TestClient(app)
    resp = client.post(
        "/api/v1/incidents",
        json={
            "title": "Test incident",
            "description": "Detailed description of an incident.",
            "category": "Application",
            "severity": "High",
        },
    )
    app.dependency_overrides.clear()
    assert resp.status_code == 403


def test_non_admin_cannot_provision_user() -> None:
    app.dependency_overrides[get_current_user] = lambda: _make_user("IT Manager")
    client = TestClient(app)
    resp = client.post(
        "/api/v1/users",
        json={
            "full_name": "New Engineer",
            "email": "new@meridianbank.internal",
            "temporary_password": "TempPassword123!",
            "role_id": "role-eng",
        },
    )
    app.dependency_overrides.clear()
    assert resp.status_code == 403


def test_engineer_and_specialist_cannot_verify_resolution() -> None:
    for role in ("IT Support Engineer", "Specialist"):
        app.dependency_overrides[get_current_user] = lambda r=role: _make_user(r)
        client = TestClient(app)
        resp = client.post(
            "/api/v1/incidents/00000000-0000-0000-0000-000000000099/resolutions",
            json={
                "root_cause": "Pool exhausted",
                "resolution_description": "Increased pool size",
                "is_workaround": False,
                "is_verified": True,
            },
        )
        app.dependency_overrides.clear()
        assert resp.status_code == 403


def test_openapi_docs_and_validation_error_format() -> None:
    client = TestClient(app)
    assert client.get("/openapi.json").status_code == 200
    assert client.get("/docs").status_code == 200

    app.dependency_overrides[get_current_user] = lambda: _make_user("Administrator")
    resp = client.post("/api/v1/incidents", json={"title": "x"})
    app.dependency_overrides.clear()
    assert resp.status_code == 422
    body = resp.json()
    assert body["error"]["code"] == "validation_error"
    assert isinstance(body["error"]["fields"], list)
