from enum import StrEnum


class Permission(StrEnum):
    INCIDENT_READ = "incident:read"
    INCIDENT_CREATE = "incident:create"
    INCIDENT_UPDATE = "incident:update"
    INCIDENT_REOPEN_CLOSED = "incident:reopen_closed"
    INVESTIGATION_CREATE = "investigation:create"
    RESOLUTION_CREATE = "resolution:create"
    RESOLUTION_VERIFY = "resolution:verify"
    AI_ANALYZE = "ai:analyze"
    AI_FEEDBACK = "ai:feedback"
    KNOWLEDGE_IMPORT = "knowledge:import"
    USER_MANAGE = "user:manage"
    AUDIT_READ = "audit:read"


ROLE_PERMISSIONS: dict[str, frozenset[Permission]] = {
    "Administrator": frozenset(Permission),
    "IT Manager": frozenset(
        {
            Permission.INCIDENT_READ,
            Permission.INCIDENT_CREATE,
            Permission.INCIDENT_UPDATE,
            Permission.INCIDENT_REOPEN_CLOSED,
            Permission.INVESTIGATION_CREATE,
            Permission.RESOLUTION_CREATE,
            Permission.RESOLUTION_VERIFY,
            Permission.AI_ANALYZE,
            Permission.AI_FEEDBACK,
            Permission.KNOWLEDGE_IMPORT,
            Permission.AUDIT_READ,
        }
    ),
    "IT Support Engineer": frozenset(
        {
            Permission.INCIDENT_READ,
            Permission.INCIDENT_CREATE,
            Permission.INCIDENT_UPDATE,
            Permission.INVESTIGATION_CREATE,
            Permission.RESOLUTION_CREATE,
            Permission.AI_ANALYZE,
            Permission.AI_FEEDBACK,
        }
    ),
    "Specialist": frozenset(
        {
            Permission.INCIDENT_READ,
            Permission.INCIDENT_CREATE,
            Permission.INCIDENT_UPDATE,
            Permission.INVESTIGATION_CREATE,
            Permission.RESOLUTION_CREATE,
            Permission.AI_ANALYZE,
            Permission.AI_FEEDBACK,
        }
    ),
    "Database Administrator": frozenset(
        {
            Permission.INCIDENT_READ,
            Permission.INCIDENT_CREATE,
            Permission.INCIDENT_UPDATE,
            Permission.INVESTIGATION_CREATE,
            Permission.RESOLUTION_CREATE,
            Permission.AI_ANALYZE,
            Permission.AI_FEEDBACK,
        }
    ),
    "Network Engineer": frozenset(
        {
            Permission.INCIDENT_READ,
            Permission.INCIDENT_CREATE,
            Permission.INCIDENT_UPDATE,
            Permission.INVESTIGATION_CREATE,
            Permission.RESOLUTION_CREATE,
            Permission.AI_ANALYZE,
            Permission.AI_FEEDBACK,
        }
    ),
    "Read Only User": frozenset({Permission.INCIDENT_READ}),
}


def has_permission(role_name: str, permission: Permission) -> bool:
    """Return True if role_name grants the requested permission."""
    return permission in ROLE_PERMISSIONS.get(role_name, frozenset())
