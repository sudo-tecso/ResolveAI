import logging
from datetime import datetime, timezone
from fastapi import HTTPException, status

from app.core.permissions import Permission, has_permission
from app.core.security import AuthenticatedUser
from app.core.supabase import get_supabase_admin
from app.repositories.supabase_repo import (
    IncidentRepository,
    InvestigationRepository,
    UserRepository,
)
from app.schemas.common import (
    IncidentCreateRequest,
    IncidentUpdateRequest,
    InvestigationCreateRequest,
    ResolutionCreateRequest,
)
from app.services.audit import write_audit_log
from app.services.embedding_service import EmbeddingService

logger = logging.getLogger("resolveai.incident_service")

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "Open": {"Investigating", "Pending", "Resolved"},
    "Investigating": {"Pending", "Resolved", "Open"},
    "Pending": {"Investigating", "Resolved"},
    "Resolved": {"Closed", "Investigating"},
    "Closed": {"Investigating"},
}

SEVERITY_TO_PRIORITY = {
    "Critical": "P1",
    "High": "P2",
    "Medium": "P3",
    "Low": "P4",
}


class IncidentService:
    """Business logic for incidents, investigations, and resolutions."""

    @staticmethod
    def _validate_ci_fk(ci_id: str | None) -> None:
        if ci_id is None:
            return
        if not IncidentRepository.get_configuration_item(ci_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Referenced configuration_item_id does not exist.",
            )

    @staticmethod
    def _validate_assignee_fk(user_id: str | None) -> None:
        if user_id is None:
            return
        profile = UserRepository.get_profile_by_id(user_id)
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Referenced assigned_to user profile does not exist.",
            )
        if not profile.get("is_active", False):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot assign incident to an inactive user.",
            )

    @staticmethod
    def create_incident(payload: IncidentCreateRequest, user: AuthenticatedUser) -> dict:
        IncidentService._validate_ci_fk(payload.configuration_item_id)
        priority = payload.priority or SEVERITY_TO_PRIORITY[payload.severity]
        created = IncidentRepository.create_incident(
            {
                "title": payload.title,
                "description": payload.description,
                "category": payload.category,
                "severity": payload.severity,
                "priority": priority,
                "status": "Open",
                "configuration_item_id": payload.configuration_item_id,
                "reported_by": user.id,
            }
        )
        write_audit_log(
            user.id,
            f"Created incident {created.get('incident_number', '')}",
            "Incident",
            created.get("id", ""),
        )
        return created

    @staticmethod
    def update_incident(
        incident_id: str, payload: IncidentUpdateRequest, user: AuthenticatedUser
    ) -> dict:
        existing = IncidentRepository.get_incident(incident_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

        updates = payload.model_dump(exclude_none=True)
        IncidentService._validate_ci_fk(updates.get("configuration_item_id"))
        IncidentService._validate_assignee_fk(updates.get("assigned_to"))

        if "status" in updates and updates["status"] != existing["status"]:
            current_status = existing["status"]
            next_status = updates["status"]
            if next_status not in ALLOWED_TRANSITIONS.get(current_status, set()):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Transition from '{current_status}' to '{next_status}' is not allowed.",
                )
            if current_status == "Closed" and not has_permission(
                user.role_name, Permission.INCIDENT_REOPEN_CLOSED
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only IT Manager or Administrator can re-open a Closed incident.",
                )
            now_iso = datetime.now(timezone.utc).isoformat()
            if next_status == "Resolved":
                updates["resolved_at"] = now_iso
            if next_status == "Closed":
                updates["closed_at"] = now_iso

        if not updates:
            return existing

        updates["updated_at"] = datetime.now(timezone.utc).isoformat()
        updated = IncidentRepository.update_incident(existing["id"], updates)
        action_desc = (
            f"Assigned incident to {updates['assigned_to']}"
            if "assigned_to" in updates
            else "Updated incident"
        )
        write_audit_log(user.id, action_desc, "Incident", existing["id"])
        return updated or existing

    @staticmethod
    def list_investigations(incident_id: str) -> list[dict]:
        existing = IncidentRepository.get_incident(incident_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
        return InvestigationRepository.list_investigations(existing["id"])

    @staticmethod
    def add_investigation(
        incident_id: str, payload: InvestigationCreateRequest, user: AuthenticatedUser
    ) -> dict:
        existing = IncidentRepository.get_incident(incident_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
        created = InvestigationRepository.create_investigation(
            {
                "incident_id": existing["id"],
                "investigator_id": user.id,
                "findings": payload.findings,
                "actions_taken": payload.actions_taken,
            }
        )
        write_audit_log(user.id, "Added investigation note", "Investigation", existing["id"])
        return created

    @staticmethod
    def list_resolutions(incident_id: str) -> list[dict]:
        existing = IncidentRepository.get_incident(incident_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
        return InvestigationRepository.list_resolutions(existing["id"])

    @staticmethod
    def record_resolution(
        incident_id: str, payload: ResolutionCreateRequest, user: AuthenticatedUser
    ) -> dict:
        if payload.is_verified and not has_permission(user.role_name, Permission.RESOLUTION_VERIFY):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only IT Manager or Administrator can verify a resolution.",
            )
        existing = IncidentRepository.get_incident(incident_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

        if payload.is_verified:
            prior = InvestigationRepository.list_resolutions(existing["id"])
            if any(r.get("is_verified") for r in prior):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="A verified resolution already exists for this incident.",
                )

        now_iso = datetime.now(timezone.utc).isoformat()
        created = InvestigationRepository.create_resolution(
            {
                "incident_id": existing["id"],
                "root_cause": payload.root_cause,
                "resolution_description": payload.resolution_description,
                "is_workaround": payload.is_workaround,
                "permanent_fix_status": "Pending" if payload.is_workaround else "Complete",
                "is_verified": payload.is_verified,
                "verified_by": user.id if payload.is_verified else None,
                "verified_at": now_iso if payload.is_verified else None,
            }
        )
        IncidentRepository.update_incident(
            existing["id"],
            {"status": "Resolved", "resolved_at": now_iso, "updated_at": now_iso},
        )
        write_audit_log(
            user.id,
            "Recorded verified resolution" if payload.is_verified else "Recorded unverified resolution",
            "Resolution",
            existing["id"],
        )
        if payload.is_verified:
            IncidentService._refresh_verified_embedding(existing, created)
        return created

    @staticmethod
    def _refresh_verified_embedding(incident: dict, verified_resolution: dict) -> None:
        """Make an explicitly verified resolution eligible for semantic retrieval."""
        if not verified_resolution.get("is_verified"):
            return
        try:
            sb = get_supabase_admin()
            EmbeddingService.upsert_incident_embedding(
                sb,
                incident,
                verified_resolution=verified_resolution,
            )
        except Exception as exc:
            logger.warning(
                "Deferred embedding refresh after resolution verification for %s: %s",
                incident.get("id"),
                exc.__class__.__name__,
            )

    @staticmethod
    def verify_resolution(resolution_id: str, user: AuthenticatedUser) -> dict:
        now_iso = datetime.now(timezone.utc).isoformat()
        updated = InvestigationRepository.verify_resolution(
            resolution_id,
            {"is_verified": True, "verified_by": user.id, "verified_at": now_iso},
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Resolution not found."
            )
        write_audit_log(user.id, "Verified resolution", "Resolution", resolution_id)
        if updated.get("incident_id"):
            inc = IncidentRepository.get_incident(updated["incident_id"])
            if inc:
                IncidentService._refresh_verified_embedding(inc, updated)
        return updated
