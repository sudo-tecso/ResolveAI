from datetime import datetime, timezone
from fastapi.testclient import TestClient

from app.core.security import AuthenticatedUser, get_current_user
from app.main import app


def _make_user(uid: str, name: str, role: str) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=uid,
        email=f"{uid}@meridianbank.internal",
        full_name=name,
        role_id=f"role-{role.lower().replace(' ', '-')}",
        role_name=role,
        department="Core Infrastructure",
        is_active=True,
    )


def test_full_synthetic_incident_lifecycle_e2e(monkeypatch) -> None:
    """Exercises the complete Phase 2 incident lifecycle with stateful in-memory persistence."""
    store = {
        "cis": [
            {
                "id": "ci-settlement",
                "name": "Core Settlement API",
                "ci_type": "Application Service",
                "environment": "PROD-EU-WEST",
            }
        ],
        "profiles": [
            {"id": "eng-1", "full_name": "Daniel Kim", "is_active": True},
            {"id": "mgr-1", "full_name": "Alex Chen", "is_active": True},
            {"id": "ro-1", "full_name": "Audit Viewer", "is_active": True},
        ],
        "incidents": [],
        "investigations": [],
        "resolutions": [],
        "audit_logs": [],
        "seq": 42,
    }

    monkeypatch.setattr(
        "app.repositories.supabase_repo.IncidentRepository.get_configuration_item",
        lambda ci_id: next((c for c in store["cis"] if c["id"] == ci_id), None),
    )
    monkeypatch.setattr(
        "app.repositories.supabase_repo.UserRepository.get_profile_by_id",
        lambda uid: next((p for p in store["profiles"] if p["id"] == uid), None),
    )

    def create_inc(payload: dict) -> dict:
        store["seq"] += 1
        now = datetime.now(timezone.utc).isoformat()
        row = {
            "id": f"inc-{store['seq']}",
            "incident_number": f"INC-{store['seq']:04d}",
            "created_at": now,
            "updated_at": now,
            "resolved_at": None,
            "configuration_items": {"name": "Core Settlement API", "environment": "PROD-EU-WEST"},
            **payload,
        }
        store["incidents"].append(row)
        return row

    def list_inc(status_filter=None, severity=None, category=None, sort_by="created_at", sort_desc=True):
        rows = list(store["incidents"])
        if status_filter and status_filter != "all":
            rows = [r for r in rows if r["status"] == status_filter]
        if severity and severity != "all":
            rows = [r for r in rows if r["severity"] == severity]
        if category and category != "all":
            rows = [r for r in rows if r["category"] == category]
        return rows

    def get_inc(inc_id: str):
        return next(
            (r for r in store["incidents"] if r["id"] == inc_id or r["incident_number"] == inc_id),
            None,
        )

    def update_inc(inc_id: str, updates: dict):
        row = get_inc(inc_id)
        if not row:
            return None
        row.update(updates)
        return row

    def create_inv(payload: dict) -> dict:
        row = {"id": f"inv-{len(store['investigations']) + 1}", "created_at": datetime.now(timezone.utc).isoformat(), **payload}
        store["investigations"].append(row)
        return row

    def create_res(payload: dict) -> dict:
        inc = get_inc(payload["incident_id"])
        row = {
            "id": f"res-{len(store['resolutions']) + 1}",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "incidents": {
                "id": inc["id"],
                "incident_number": inc["incident_number"],
                "title": inc["title"],
                "category": inc["category"],
                "configuration_items": {"name": "Core Settlement API"},
            },
            **payload,
        }
        store["resolutions"].append(row)
        return row

    def verify_res(res_id: str, updates: dict):
        row = next((r for r in store["resolutions"] if r["id"] == res_id), None)
        if not row:
            return None
        row.update(updates)
        return row

    monkeypatch.setattr("app.repositories.supabase_repo.IncidentRepository.create_incident", create_inc)
    monkeypatch.setattr("app.repositories.supabase_repo.IncidentRepository.list_incidents", list_inc)
    monkeypatch.setattr("app.repositories.supabase_repo.IncidentRepository.get_incident", get_inc)
    monkeypatch.setattr("app.repositories.supabase_repo.IncidentRepository.update_incident", update_inc)
    monkeypatch.setattr("app.repositories.supabase_repo.InvestigationRepository.create_investigation", create_inv)
    monkeypatch.setattr(
        "app.repositories.supabase_repo.InvestigationRepository.list_investigations",
        lambda iid: [x for x in store["investigations"] if x["incident_id"] == iid],
    )
    monkeypatch.setattr("app.repositories.supabase_repo.InvestigationRepository.create_resolution", create_res)
    monkeypatch.setattr(
        "app.repositories.supabase_repo.InvestigationRepository.list_resolutions",
        lambda iid: [x for x in store["resolutions"] if x["incident_id"] == iid],
    )
    monkeypatch.setattr("app.repositories.supabase_repo.InvestigationRepository.verify_resolution", verify_res)
    monkeypatch.setattr(
        "app.repositories.supabase_repo.InvestigationRepository.list_knowledge_resolutions",
        lambda verified_only=False: [
            r for r in store["resolutions"] if (not verified_only or r["is_verified"])
        ],
    )
    monkeypatch.setattr(
        "app.repositories.supabase_repo.AuditRepository.fetch_analytics_records",
        lambda: (store["incidents"], store["resolutions"]),
    )
    monkeypatch.setattr(
        "app.services.incident_service.write_audit_log",
        lambda uid, act, etype, eid: store["audit_logs"].append({"user_id": uid, "action": act, "entity_type": etype, "entity_id": eid}),
    )

    client = TestClient(app)

    # 1. Sign in as IT Support Engineer
    app.dependency_overrides[get_current_user] = lambda: _make_user("eng-1", "Daniel Kim", "IT Support Engineer")
    assert client.get("/api/v1/auth/me").json()["role_name"] == "IT Support Engineer"

    # 2. Create incident
    r_create = client.post(
        "/api/v1/incidents",
        json={
            "title": "SWIFT Gateway Timeout Spike",
            "description": "p99 latency above 2400ms during morning clearing.",
            "category": "Application",
            "severity": "Critical",
            "configuration_item_id": "ci-settlement",
        },
    )
    assert r_create.status_code == 201
    inc_id = r_create.json()["id"]
    assert r_create.json()["incident_number"] == "INC-0043"

    # 3 & 4. List & filter
    r_list = client.get("/api/v1/incidents?severity=Critical&q=SWIFT")
    assert r_list.status_code == 200
    assert r_list.json()["total"] == 1

    # 5. Open details
    assert client.get(f"/api/v1/incidents/{inc_id}").status_code == 200

    # 6 & 7. Assign & transition Open -> Investigating -> Pending
    assert client.patch(f"/api/v1/incidents/{inc_id}", json={"assigned_to": "eng-1", "status": "Investigating"}).status_code == 200
    assert client.patch(f"/api/v1/incidents/{inc_id}", json={"status": "Pending"}).status_code == 200

    # 8. Add investigation note
    assert client.post(f"/api/v1/incidents/{inc_id}/investigations", json={"findings": "Pool 32/32 saturated", "actions_taken": "Thread dump"}).status_code == 201

    # 9. Record unverified resolution
    r_res = client.post(
        f"/api/v1/incidents/{inc_id}/resolutions",
        json={"root_cause": "Pool exhaustion", "resolution_description": "Increased pool to 64", "is_workaround": False, "is_verified": False},
    )
    assert r_res.status_code == 201
    res_id = r_res.json()["id"]

    # 10. Verify as IT Manager
    app.dependency_overrides[get_current_user] = lambda: _make_user("mgr-1", "Alex Chen", "IT Manager")
    r_ver = client.post(f"/api/v1/resolutions/{res_id}/verify")
    assert r_ver.status_code == 200
    assert r_ver.json()["is_verified"] is True

    # 11. Confirm Analytics & Knowledge Base updated
    r_ana = client.get("/api/v1/analytics/summary").json()
    assert r_ana["total_incidents"] == 1
    assert r_ana["resolved_incidents"] == 1
    assert r_ana["verified_resolutions"] == 1
    assert r_ana["mttr_sample_size"] == 1
    assert len(client.get("/api/v1/knowledge-base?verified_only=true").json()) == 1

    # 12. Read-only user cannot write
    app.dependency_overrides[get_current_user] = lambda: _make_user("ro-1", "Audit Viewer", "Read Only User")
    assert client.post("/api/v1/incidents", json={"title": "Blocked", "description": "Should fail 403", "category": "Application", "severity": "Low"}).status_code == 403

    # 13. Signed out / unauthenticated blocked
    app.dependency_overrides.clear()
    assert client.get("/api/v1/incidents").status_code == 401

    # 14. Re-authenticate and confirm persistence
    fresh_client = TestClient(app)
    app.dependency_overrides[get_current_user] = lambda: _make_user("eng-1", "Daniel Kim", "IT Support Engineer")
    assert fresh_client.get(f"/api/v1/incidents/{inc_id}").json()["status"] == "Resolved"
    app.dependency_overrides.clear()
