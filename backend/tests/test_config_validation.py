import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_settings_supports_current_and_legacy_supabase_keys() -> None:
    s1 = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_publishable_key="sb_publishable_test",
        supabase_secret_key="sb_secret_test",
        supabase_jwt_secret="jwt-secret-test",
    )
    assert s1.effective_publishable_key == "sb_publishable_test"
    assert s1.effective_secret_key == "sb_secret_test"
    assert s1.validate_required_supabase() == []

    s2 = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_anon_key="legacy_anon",
        supabase_service_role_key="legacy_service_role",
        supabase_jwt_secret="jwt-secret-test",
    )
    assert s2.effective_publishable_key == "legacy_anon"
    assert s2.effective_secret_key == "legacy_service_role"
    assert s2.validate_required_supabase() == []


def test_settings_rejects_invalid_supabase_url() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, supabase_url="ftp://invalid-url.example")


def test_settings_reports_missing_required_supabase_keys() -> None:
    s = Settings(_env_file=None)
    missing = s.validate_required_supabase()
    assert "SUPABASE_URL" in missing
    assert "SUPABASE_SECRET_KEY" in missing
    assert "SUPABASE_JWT_SECRET" in missing
