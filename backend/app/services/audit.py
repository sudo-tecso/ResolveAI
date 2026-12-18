from app.core.supabase import get_supabase_admin


def write_audit_log(user_id: str | None, action: str, entity_type: str, entity_id: str) -> None:
    """Record an auditable event in Supabase audit_logs."""
    sb = get_supabase_admin()
    sb.table("audit_logs").insert(
        {
            "user_id": user_id,
            "action": action,
            "entity_type": entity_type,
            "entity_id": entity_id,
        }
    ).execute()
