from app.api.v1.knowledge_analytics import compute_analytics_summary


def test_analytics_empty_dataset() -> None:
    out = compute_analytics_summary([], [])
    assert out.total_incidents == 0
    assert out.open_incidents == 0
    assert out.resolved_incidents == 0
    assert out.mttr_minutes is None
    assert out.mttr_sample_size == 0
    assert out.recurring_groups == []


def test_analytics_mttr_handles_missing_and_invalid_resolved_at() -> None:
    incidents = [
        {
            "id": "1",
            "category": "Application",
            "severity": "Critical",
            "status": "Resolved",
            "configuration_item_id": "ci-1",
            "configuration_items": {"name": "Core Settlement API"},
            "created_at": "2026-12-16T08:00:00Z",
            "resolved_at": "2026-12-16T09:00:00Z",  # 60 mins
        },
        {
            "id": "2",
            "category": "Application",
            "severity": "High",
            "status": "Closed",
            "configuration_item_id": "ci-1",
            "configuration_items": {"name": "Core Settlement API"},
            "created_at": "2026-12-16T10:00:00Z",
            "resolved_at": "2026-12-16T12:00:00Z",  # 120 mins
        },
        {
            "id": "3",
            "category": "Database",
            "severity": "Medium",
            "status": "Resolved",
            "configuration_item_id": "ci-2",
            "configuration_items": {"name": "Ledger DB"},
            "created_at": "2026-12-16T10:00:00Z",
            "resolved_at": None,  # missing -> excluded from MTTR
        },
        {
            "id": "4",
            "category": "Network",
            "severity": "Low",
            "status": "Open",
            "configuration_item_id": "ci-3",
            "configuration_items": {"name": "Card Switch"},
            "created_at": "2026-12-16T11:00:00Z",
            "resolved_at": None,
        },
    ]
    resolutions = [{"id": "r1", "is_verified": True}, {"id": "r2", "is_verified": False}]

    out = compute_analytics_summary(incidents, resolutions)
    assert out.total_incidents == 4
    assert out.open_incidents == 1
    assert out.resolved_incidents == 3
    assert out.critical_incidents == 1
    assert out.critical_open_incidents == 0
    assert out.verified_resolutions == 1
    assert out.mttr_sample_size == 2
    assert out.mttr_minutes == 90.0
    assert out.by_category["Application"] == 2
    assert out.by_status["Open"] == 1
    assert len(out.recurring_groups) == 1
    assert out.recurring_groups[0].configuration_item_name == "Core Settlement API"
    assert out.recurring_groups[0].incident_count == 2
