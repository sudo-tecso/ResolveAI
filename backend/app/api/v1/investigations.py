from fastapi import APIRouter, Depends, status

from app.core.permissions import Permission
from app.core.security import AuthenticatedUser, require_permission
from app.schemas.common import InvestigationCreateRequest, ResolutionCreateRequest
from app.services.incident_service import IncidentService

router = APIRouter(tags=["investigations"])


@router.get("/incidents/{incident_id}/investigations")
def list_investigations(
    incident_id: str,
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> list[dict]:
    """List investigation notes for an incident."""
    return IncidentService.list_investigations(incident_id)


@router.post("/incidents/{incident_id}/investigations", status_code=status.HTTP_201_CREATED)
def add_investigation(
    incident_id: str,
    payload: InvestigationCreateRequest,
    user: AuthenticatedUser = Depends(require_permission(Permission.INVESTIGATION_CREATE)),
) -> dict:
    """Add an investigation note/finding to an incident (investigator derived from token)."""
    return IncidentService.add_investigation(incident_id, payload, user)


@router.get("/incidents/{incident_id}/resolutions")
def list_resolutions(
    incident_id: str,
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> list[dict]:
    """List resolution records for an incident."""
    return IncidentService.list_resolutions(incident_id)


@router.post("/incidents/{incident_id}/resolutions", status_code=status.HTTP_201_CREATED)
def record_resolution(
    incident_id: str,
    payload: ResolutionCreateRequest,
    user: AuthenticatedUser = Depends(require_permission(Permission.RESOLUTION_CREATE)),
) -> dict:
    """Record a resolution attempt. Only IT Manager or Administrator may mark it verified."""
    return IncidentService.record_resolution(incident_id, payload, user)


@router.post("/resolutions/{resolution_id}/verify")
def verify_resolution(
    resolution_id: str,
    user: AuthenticatedUser = Depends(require_permission(Permission.RESOLUTION_VERIFY)),
) -> dict:
    """Verify an existing resolution (verifier derived from token; IT Manager/Admin only)."""
    return IncidentService.verify_resolution(resolution_id, user)
