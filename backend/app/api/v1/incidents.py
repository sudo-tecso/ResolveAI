import math
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status

from app.core.permissions import Permission
from app.core.security import AuthenticatedUser, require_permission
from app.repositories.supabase_repo import IncidentRepository
from app.schemas.common import IncidentCreateRequest, IncidentUpdateRequest, PaginatedIncidentsOut
from app.services.ai_service import AIService
from app.services.incident_service import IncidentService

router = APIRouter(tags=["incidents"])

ALLOWED_SORT_FIELDS = {"created_at", "updated_at", "severity", "status", "incident_number"}


@router.get("/configuration-items")
def list_configuration_items(
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> list[dict]:
    """List configuration items (IT systems/infrastructure)."""
    return IncidentRepository.list_configuration_items()


@router.get("/incidents", response_model=PaginatedIncidentsOut)
def list_incidents(
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    category: str | None = Query(default=None),
    q: str | None = Query(default=None),
    sort_by: Literal["created_at", "updated_at", "severity", "status", "incident_number"] = Query(
        default="created_at"
    ),
    sort_dir: Literal["asc", "desc"] = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> PaginatedIncidentsOut:
    """List incidents with safe filtering, allow-listed sorting, and pagination."""
    safe_sort = sort_by if sort_by in ALLOWED_SORT_FIELDS else "created_at"
    rows = IncidentRepository.list_incidents(
        status_filter=status_filter,
        severity=severity,
        category=category,
        sort_by=safe_sort,
        sort_desc=(sort_dir == "desc"),
    )
    if q:
        needle = q.strip().lower()
        rows = [
            r
            for r in rows
            if needle in (r.get("incident_number") or "").lower()
            or needle in (r.get("title") or "").lower()
            or needle in (r.get("description") or "").lower()
        ]
    total = len(rows)
    total_pages = max(1, math.ceil(total / page_size))
    start = (page - 1) * page_size
    return PaginatedIncidentsOut(
        items=rows[start : start + page_size],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("/incidents", status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreateRequest,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_CREATE)),
) -> dict:
    """Create a new incident record and trigger asynchronous AI analysis after save."""
    created = IncidentService.create_incident(payload, user)
    if created.get("id"):
        try:
            job = AIService.enqueue_analysis_job(
                created["id"], user.id, trigger_type="auto_on_create"
            )
            if job.get("id"):
                background_tasks.add_task(
                    AIService.execute_analysis_job, job["id"], created["id"]
                )
        except Exception:
            # Never fail incident creation if async job enqueueing encounters a transient error
            pass
    return created


@router.get("/incidents/{incident_id}")
def get_incident(
    incident_id: str,
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> dict:
    """Retrieve a single incident by UUID or incident_number."""
    inc = IncidentRepository.get_incident(incident_id)
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    return inc


@router.patch("/incidents/{incident_id}")
def update_incident(
    incident_id: str,
    payload: IncidentUpdateRequest,
    user: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_UPDATE)),
) -> dict:
    """Update incident details, assignee, or status (enforcing valid transitions)."""
    return IncidentService.update_incident(incident_id, payload, user)
