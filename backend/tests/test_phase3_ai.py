from fastapi.testclient import TestClient

from ai_engine.importer import parse_historical_csv
from ai_engine.rag import PotentialCauseOut, RecommendationDraft, StructuredAIAnalysis, _filter_ungrounded_citations
from ai_engine.sanitizer import sanitize_text
from app.core.security import AuthenticatedUser, get_current_user
from app.main import app


def _user(role_name: str, uid: str = "u-1") -> AuthenticatedUser:
    return AuthenticatedUser(
        id=uid,
        email="ai-test@meridianbank.internal",
        full_name="AI Tester",
        role_id="r-1",
        role_name=role_name,
        department="Core Infrastructure",
        is_active=True,
    )


def test_sanitizer_redacts_pii_and_secrets() -> None:
    raw = "User a.chen@bank.internal failed with Bearer abc123xyz and card 4111 2222 3333 4444."
    cleaned = sanitize_text(raw)
    assert "a.chen@bank.internal" not in cleaned
    assert "abc123xyz" not in cleaned
    assert "4111 2222 3333 4444" not in cleaned
    assert "[REDACTED_EMAIL]" in cleaned
    assert "[REDACTED_SECRET]" in cleaned
    assert "[REDACTED_CARD]" in cleaned


def test_citation_scrubber_removes_unverified_incident_numbers() -> None:
    draft = StructuredAIAnalysis(
        summary="Matches INC-0018 and hallucinated INC-9999.",
        domain="Payment Clearing",
        failure_mode="Pool Exhaustion",
        suggested_priority="P1",
        limitations="Demo test",
        potential_causes=[
            PotentialCauseOut(title="Pool", evidence="Seen in INC-0018 and INC-8888"),
        ],
        recommendations=[
            RecommendationDraft(recommendation="Check pool", supporting_evidence="Ref INC-7777"),
        ],
    )
    scrubbed = _filter_ungrounded_citations(draft, {"INC-0018"})
    assert "INC-0018" in scrubbed.summary
    assert "INC-9999" not in scrubbed.summary
    assert "INC-8888" not in scrubbed.potential_causes[0].evidence
    assert "INC-7777" not in scrubbed.recommendations[0].supporting_evidence


def test_historical_csv_parser_distinguishes_verified_status() -> None:
    csv_text = (
        "title,description,category,severity,priority,status,affected_system,root_cause,resolution_description,is_workaround,is_verified\n"
        "Pool Exhaustion,Settlement API 504 timeouts during burst,Application,Critical,P1,Resolved,Core Settlement API,HikariCP limit,Increased maxPoolSize to 64,false,true\n"
        "Cache Desync,Branch SSO token errors after rotation,Authentication,High,P2,Resolved,Identity Gateway (ADFS),Key cache stale,Manual cache flush,true,false\n"
    )
    rows = parse_historical_csv(csv_text)
    assert len(rows) == 2
    assert rows[0]["is_verified"] is True
    assert rows[0]["is_workaround"] is False
    assert rows[1]["is_verified"] is False
    assert rows[1]["is_workaround"] is True


def test_ai_endpoints_rbac_enforcement() -> None:
    client = TestClient(app)

    # Read Only User cannot trigger analysis, submit feedback, or import CSV
    app.dependency_overrides[get_current_user] = lambda: _user("Read Only User")
    assert client.post("/api/v1/ai/analyze/inc-1").status_code == 403
    assert client.patch("/api/v1/ai/recommendations/rec-1", json={"status": "Accepted"}).status_code == 403
    assert client.post("/api/v1/ai/import-historical", json={"csv_content": "title,description\na,long enough text"}).status_code == 403

    # IT Support Engineer cannot import historical CSV
    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer")
    assert client.post("/api/v1/ai/import-historical", json={"csv_content": "title,description\na,long enough text"}).status_code == 403
    app.dependency_overrides.clear()


def test_create_incident_triggers_async_ai_job(monkeypatch) -> None:
    enqueued: list[tuple[str, str]] = []
    executed: list[tuple[str, str]] = []

    monkeypatch.setattr("app.services.incident_service.IncidentRepository.get_configuration_item", lambda _: {"id": "ci-1"})
    monkeypatch.setattr(
        "app.services.incident_service.IncidentRepository.create_incident",
        lambda p: {"id": "inc-async-1", "incident_number": "INC-0050", **p},
    )
    monkeypatch.setattr("app.services.incident_service.write_audit_log", lambda *_: None)

    def fake_enqueue(inc_id: str, uid: str | None, trigger_type: str = "auto_on_create") -> dict:
        enqueued.append((inc_id, trigger_type))
        return {"id": "job-1", "incident_id": inc_id, "status": "queued"}

    def fake_exec(job_id: str, inc_id: str) -> None:
        executed.append((job_id, inc_id))

    monkeypatch.setattr("app.api.v1.incidents.AIService.enqueue_analysis_job", fake_enqueue)
    monkeypatch.setattr("app.api.v1.incidents.AIService.execute_analysis_job", fake_exec)

    app.dependency_overrides[get_current_user] = lambda: _user("IT Support Engineer", uid="eng-1")
    client = TestClient(app)
    resp = client.post(
        "/api/v1/incidents",
        json={
            "title": "Async trigger test",
            "description": "Testing automatic background AI analysis on incident create.",
            "category": "Application",
            "severity": "High",
            "configuration_item_id": "ci-1",
        },
    )
    app.dependency_overrides.clear()
    assert resp.status_code == 201
    assert enqueued == [("inc-async-1", "auto_on_create")]
    assert executed == [("job-1", "inc-async-1")]
