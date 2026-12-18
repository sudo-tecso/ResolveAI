import io
import json

import openpyxl
from fastapi.testclient import TestClient

from ai_engine.importer import parse_tabular_bytes, stage_historical_import
from app.core.security import AuthenticatedUser, get_current_user
from app.main import app


def _manager() -> AuthenticatedUser:
    return AuthenticatedUser(
        id="mgr-1",
        email="mgr@meridianbank.internal",
        full_name="Alex Chen",
        role_id="role-mgr",
        role_name="IT Manager",
        department="Core Infrastructure",
        is_active=True,
    )


def test_stage_import_classifies_all_five_states_and_never_auto_verifies() -> None:
    raw_rows = [
        # 1. verified_resolved (explicit is_verified=true)
        {
            "ticket_id": "JIRA-101",
            "summary": "Settlement Pool Exhaustion",
            "details": "HTTP 504 timeouts during 09:00 clearing burst.",
            "cat": "Application",
            "sev": "Critical",
            "st": "Resolved",
            "ci": "Core Settlement API",
            "rc": "HikariCP maxPoolSize=32 saturated",
            "fix": "Increased maxPoolSize to 64",
            "is_verified": "true",
        },
        # 2. unverified_resolved (status=Resolved MUST NOT auto-verify!)
        {
            "ticket_id": "JIRA-102",
            "summary": "ADFS Cache Desync",
            "details": "Branch teller SSO token failures after rotation.",
            "cat": "Authentication",
            "sev": "High",
            "st": "Resolved",
            "ci": "Identity Gateway (ADFS)",
            "rc": "Stale edge cache",
            "fix": "Manual cache flush",
            "is_verified": "false",
        },
        # 3. open_in_progress
        {
            "ticket_id": "JIRA-103",
            "summary": "Replica Lag Investigation",
            "details": "WAL replay lag above 1,500ms on read replica.",
            "cat": "Database",
            "sev": "High",
            "st": "Investigating",
            "ci": "PostgreSQL Ledger Cluster",
            "rc": "",
            "fix": "",
            "is_verified": "true",  # Open record cannot be verified
        },
        # 4. duplicate_merged (same ticket_id as JIRA-101)
        {
            "ticket_id": "JIRA-101",
            "summary": "Duplicate row",
            "details": "Duplicate description text here.",
            "cat": "Application",
            "sev": "Low",
            "st": "Open",
            "ci": "",
            "rc": "",
            "fix": "",
            "is_verified": "false",
        },
        # 5. incomplete (Resolved without resolution_description)
        {
            "ticket_id": "JIRA-104",
            "summary": "Incomplete Resolved Ticket",
            "details": "Detailed description of issue > 10 chars.",
            "cat": "Network",
            "sev": "Medium",
            "st": "Resolved",
            "ci": "Retail Card Switch",
            "rc": "Unknown",
            "fix": "",
            "is_verified": "false",
        },
    ]

    mapping = {
        "source_record_id": "ticket_id",
        "title": "summary",
        "description": "details",
        "category": "cat",
        "severity": "sev",
        "status": "st",
        "affected_system": "ci",
        "root_cause": "rc",
        "resolution_description": "fix",
    }

    report = stage_historical_import(
        raw_rows=raw_rows,
        source_system="jira_itsm",
        field_mapping=mapping,
        mask_fields=["rc"],
        existing_source_ids={"JIRA-099"},
    )
    assert report.total_rows == 5
    assert report.classification_counts["verified_resolved"] == 1
    assert report.classification_counts["unverified_resolved"] == 1
    assert report.classification_counts["open_in_progress"] == 1
    assert report.classification_counts["duplicate_merged"] == 1
    assert report.classification_counts["incomplete"] == 1
    assert report.staged_rows[0].root_cause == "[MASKED_SENSITIVE_FIELD]"
    assert report.staged_rows[1].is_verified is False
    assert report.staged_rows[2].is_verified is False


def test_excel_xlsx_parsing_and_preview_endpoint(monkeypatch) -> None:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["source_record_id", "title", "description", "status", "resolution_description", "is_verified"])
    ws.append(["SN-200", "ATM Switch Timeout", "ISO-8583 queue saturation on backup uplink.", "Resolved", "Reset keepalive timers", "false"])
    buf = io.BytesIO()
    wb.save(buf)

    parsed = parse_tabular_bytes("sample.xlsx", buf.getvalue())
    assert len(parsed) == 1
    assert parsed[0]["source_record_id"] == "SN-200"

    monkeypatch.setattr("app.services.ai_service.AIService._fetch_existing_source_ids", lambda _: set())
    app.dependency_overrides[get_current_user] = _manager
    client = TestClient(app)

    resp = client.post(
        "/api/v1/ai/import-preview",
        data={
            "source_system": "servicenow",
            "field_mapping": json.dumps({}),
            "mask_fields": json.dumps([]),
        },
        files={"file": ("sample.xlsx", buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    app.dependency_overrides.clear()
    assert resp.status_code == 200
    body = resp.json()
    assert body["classification_counts"]["unverified_resolved"] == 1
