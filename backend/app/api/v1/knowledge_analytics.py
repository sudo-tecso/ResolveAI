from datetime import datetime
from fastapi import APIRouter, Depends, Query

from app.core.permissions import Permission
from app.core.security import AuthenticatedUser, require_permission
from app.repositories.supabase_repo import AuditRepository, InvestigationRepository
from app.schemas.common import AnalyticsSummaryOut, RecurringGroupOut

router = APIRouter(tags=["knowledge-analytics"])

CATEGORIES = ("Application", "Database", "Authentication", "Network", "Capacity")
STATUSES = ("Open", "Investigating", "Pending", "Resolved", "Closed")
RESOLVED_STATUSES = {"Resolved", "Closed"}


def _parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return None


def compute_analytics_summary(
    incidents: list[dict], resolutions: list[dict]
) -> AnalyticsSummaryOut:
    """Compute operational metrics from actual incident timestamps and resolutions."""
    total = len(incidents)
    open_count = sum(1 for i in incidents if i.get("status") not in RESOLVED_STATUSES)
    critical_count = sum(1 for i in incidents if i.get("severity") == "Critical")
    critical_open_count = sum(
        1
        for i in incidents
        if i.get("severity") == "Critical" and i.get("status") not in RESOLVED_STATUSES
    )
    resolved_count = sum(1 for i in incidents if i.get("status") in RESOLVED_STATUSES)
    verified_count = sum(1 for r in resolutions if r.get("is_verified"))

    # MTTR in minutes across resolved/closed incidents with valid created_at & resolved_at
    durations: list[float] = []
    for inc in incidents:
        if inc.get("status") not in RESOLVED_STATUSES:
            continue
        created = _parse_iso(inc.get("created_at"))
        resolved = _parse_iso(inc.get("resolved_at"))
        if created and resolved and resolved >= created:
            durations.append((resolved - created).total_seconds() / 60.0)

    mttr_minutes = round(sum(durations) / len(durations), 1) if durations else None

    by_category: dict[str, int] = {c: 0 for c in CATEGORIES}
    by_status: dict[str, int] = {s: 0 for s in STATUSES}
    recurring_map: dict[tuple[str, str], dict] = {}

    for inc in incidents:
        cat = inc.get("category")
        if cat in by_category:
            by_category[cat] += 1
        st = inc.get("status")
        if st in by_status:
            by_status[st] += 1

        ci_id = inc.get("configuration_item_id")
        if ci_id and cat:
            key = (ci_id, cat)
            if key not in recurring_map:
                ci_name = (inc.get("configuration_items") or {}).get("name") or "Unknown CI"
                recurring_map[key] = {
                    "configuration_item_id": ci_id,
                    "configuration_item_name": ci_name,
                    "category": cat,
                    "incident_count": 0,
                }
            recurring_map[key]["incident_count"] += 1

    recurring_groups = [
        RecurringGroupOut(**g)
        for g in sorted(
            (v for v in recurring_map.values() if v["incident_count"] >= 2),
            key=lambda x: x["incident_count"],
            reverse=True,
        )
    ]

    return AnalyticsSummaryOut(
        total_incidents=total,
        open_incidents=open_count,
        critical_incidents=critical_count,
        critical_open_incidents=critical_open_count,
        resolved_incidents=resolved_count,
        verified_resolutions=verified_count,
        mttr_minutes=mttr_minutes,
        mttr_sample_size=len(durations),
        by_category=by_category,
        by_status=by_status,
        recurring_groups=recurring_groups,
        recent_incidents=incidents[:5],
    )


@router.get("/knowledge-base")
def search_knowledge_base(
    q: str | None = Query(default=None),
    verified_only: bool = Query(default=False),
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> list[dict]:
    """Search recorded resolutions joined with incident and CI context."""
    rows = InvestigationRepository.list_knowledge_resolutions(verified_only=verified_only)
    if q:
        needle = q.strip().lower()
        rows = [
            r
            for r in rows
            if needle in (r.get("root_cause") or "").lower()
            or needle in (r.get("resolution_description") or "").lower()
            or needle in ((r.get("incidents") or {}).get("title") or "").lower()
            or needle in ((r.get("incidents") or {}).get("incident_number") or "").lower()
        ]
    return rows


@router.get("/analytics/summary", response_model=AnalyticsSummaryOut)
def get_analytics_summary(
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> AnalyticsSummaryOut:
    """Compute operational metrics directly from Supabase incident and resolution records."""
    incidents, resolutions = AuditRepository.fetch_analytics_records()
    return compute_analytics_summary(incidents, resolutions)


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    _: AuthenticatedUser = Depends(require_permission(Permission.AUDIT_READ)),
) -> list[dict]:
    """List recent audit log entries (Administrator and IT Manager only)."""
    return AuditRepository.list_audit_logs(limit=limit)
