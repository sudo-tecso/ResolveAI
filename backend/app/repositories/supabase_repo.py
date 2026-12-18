from app.core.supabase import get_supabase_admin


class UserRepository:
    """Supabase data access for roles and user profiles."""

    @staticmethod
    def list_roles() -> list[dict]:
        sb = get_supabase_admin()
        res = sb.table("roles").select("id, role_name, description, created_at").order("role_name").execute()
        return res.data or []

    @staticmethod
    def list_profiles() -> list[dict]:
        sb = get_supabase_admin()
        res = (
            sb.table("profiles")
            .select("id, full_name, email, role_id, department, is_active, created_at, roles(role_name)")
            .order("full_name")
            .execute()
        )
        return res.data or []

    @staticmethod
    def create_auth_user(email: str, password: str) -> str | None:
        sb = get_supabase_admin()
        auth_res = sb.auth.admin.create_user(
            {"email": email, "password": password, "email_confirm": True}
        )
        user = getattr(auth_res, "user", None)
        return getattr(user, "id", None) if user else None

    @staticmethod
    def delete_auth_user(user_id: str) -> None:
        sb = get_supabase_admin()
        sb.auth.admin.delete_user(user_id)

    @staticmethod
    def insert_profile(payload: dict) -> dict:
        sb = get_supabase_admin()
        res = sb.table("profiles").insert(payload).execute()
        return (res.data or [{}])[0]

    @staticmethod
    def get_profile_by_id(user_id: str) -> dict | None:
        sb = get_supabase_admin()
        res = sb.table("profiles").select("id, full_name, is_active").eq("id", user_id).limit(1).execute()
        return res.data[0] if res.data else None

    @staticmethod
    def update_profile(user_id: str, updates: dict) -> dict | None:
        sb = get_supabase_admin()
        res = sb.table("profiles").update(updates).eq("id", user_id).execute()
        return res.data[0] if res.data else None


class IncidentRepository:
    """Supabase data access for configuration items and incidents."""

    @staticmethod
    def list_configuration_items() -> list[dict]:
        sb = get_supabase_admin()
        res = sb.table("configuration_items").select("*").order("name").execute()
        return res.data or []

    @staticmethod
    def get_configuration_item(ci_id: str) -> dict | None:
        sb = get_supabase_admin()
        res = sb.table("configuration_items").select("id, name").eq("id", ci_id).limit(1).execute()
        return res.data[0] if res.data else None

    @staticmethod
    def list_incidents(
        status_filter: str | None = None,
        severity: str | None = None,
        category: str | None = None,
        sort_by: str = "created_at",
        sort_desc: bool = True,
    ) -> list[dict]:
        sb = get_supabase_admin()
        query = (
            sb.table("incidents")
            .select("*, configuration_items(name, environment)")
            .order(sort_by, desc=sort_desc)
        )
        if status_filter and status_filter != "all":
            query = query.eq("status", status_filter)
        if severity and severity != "all":
            query = query.eq("severity", severity)
        if category and category != "all":
            query = query.eq("category", category)
        return query.execute().data or []

    @staticmethod
    def create_incident(payload: dict) -> dict:
        sb = get_supabase_admin()
        res = sb.table("incidents").insert(payload).execute()
        return (res.data or [{}])[0]

    @staticmethod
    def get_incident(incident_id: str) -> dict | None:
        sb = get_supabase_admin()
        col = "incident_number" if incident_id.startswith("INC-") else "id"
        res = (
            sb.table("incidents")
            .select("*, configuration_items(name, environment, ci_type)")
            .eq(col, incident_id)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None

    @staticmethod
    def update_incident(incident_id: str, updates: dict) -> dict | None:
        sb = get_supabase_admin()
        res = sb.table("incidents").update(updates).eq("id", incident_id).execute()
        return res.data[0] if res.data else None


class InvestigationRepository:
    """Supabase data access for investigations, resolutions, and knowledge base."""

    @staticmethod
    def list_investigations(incident_id: str) -> list[dict]:
        sb = get_supabase_admin()
        res = (
            sb.table("investigations")
            .select("*, profiles(full_name, department)")
            .eq("incident_id", incident_id)
            .order("created_at", desc=True)
            .execute()
        )
        return res.data or []

    @staticmethod
    def create_investigation(payload: dict) -> dict:
        sb = get_supabase_admin()
        res = sb.table("investigations").insert(payload).execute()
        return (res.data or [{}])[0]

    @staticmethod
    def list_resolutions(incident_id: str) -> list[dict]:
        sb = get_supabase_admin()
        res = (
            sb.table("resolutions")
            .select("*")
            .eq("incident_id", incident_id)
            .order("created_at", desc=True)
            .execute()
        )
        return res.data or []

    @staticmethod
    def create_resolution(payload: dict) -> dict:
        sb = get_supabase_admin()
        res = sb.table("resolutions").insert(payload).execute()
        return (res.data or [{}])[0]

    @staticmethod
    def verify_resolution(resolution_id: str, updates: dict) -> dict | None:
        sb = get_supabase_admin()
        res = sb.table("resolutions").update(updates).eq("id", resolution_id).execute()
        return res.data[0] if res.data else None

    @staticmethod
    def list_knowledge_resolutions(verified_only: bool = False) -> list[dict]:
        sb = get_supabase_admin()
        query = (
            sb.table("resolutions")
            .select("*, incidents(id, incident_number, title, category, configuration_items(name))")
            .order("created_at", desc=True)
        )
        if verified_only:
            query = query.eq("is_verified", True)
        return query.execute().data or []


class AuditRepository:
    """Supabase data access for analytics and audit logs."""

    @staticmethod
    def list_audit_logs(limit: int = 50) -> list[dict]:
        sb = get_supabase_admin()
        res = (
            sb.table("audit_logs")
            .select("*, profiles(full_name, email)")
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return res.data or []

    @staticmethod
    def fetch_analytics_records() -> tuple[list[dict], list[dict]]:
        sb = get_supabase_admin()
        incidents = (
            sb.table("incidents")
            .select(
                "id, incident_number, title, category, severity, status, "
                "configuration_item_id, configuration_items(name), created_at, resolved_at"
            )
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )
        resolutions = sb.table("resolutions").select("id, is_verified").execute().data or []
        return incidents, resolutions
