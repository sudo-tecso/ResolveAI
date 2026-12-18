from functools import lru_cache

from supabase import Client, create_client

from app.core.config import get_settings


@lru_cache
def get_supabase_admin() -> Client:
    """Return singleton Supabase client using the server-side Secret (service_role) key."""
    settings = get_settings()
    secret_key = settings.effective_secret_key
    if not settings.supabase_url or not secret_key:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) must be configured."
        )
    return create_client(settings.supabase_url, secret_key)


def check_supabase_health() -> tuple[bool, str]:
    """Verify Supabase configuration and basic connectivity without logging secrets."""
    settings = get_settings()
    missing = settings.validate_required_supabase()
    if missing:
        return False, f"missing configuration: {', '.join(missing)}"
    try:
        client = get_supabase_admin()
        client.table("roles").select("id").limit(1).execute()
        return True, "connected"
    except Exception as exc:  # pragma: no cover
        return False, f"error: {exc.__class__.__name__}"
