from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "ResolveAI"
    app_env: Literal["development", "staging", "production", "test"] = "development"
    debug: bool = False
    log_level: str = "INFO"
    api_v1_prefix: str = "/api/v1"
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])

    # Supabase Cloud
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_anon_key: str = ""
    supabase_secret_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    supabase_db_password: str = ""

    # Phase 3 AI Engine (Embeddings + Local Ollama RAG)
    embedding_model_name: str = "all-MiniLM-L6-v2"
    embedding_dimension: int = 384
    embedding_version: str = "v1"
    retrieval_top_k: int = 5
    retrieval_min_similarity: float = 0.35
    llm_provider: Literal["ollama", "custom"] = "ollama"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "gemma4:e4b"
    ollama_timeout_seconds: float = 120.0

    # Durable AI Worker & Rate Limits
    ai_worker_enabled: bool = True
    ai_worker_poll_interval_seconds: float = 2.0
    ai_worker_stale_seconds: int = 180
    ai_job_max_attempts: int = 3
    ai_job_retry_base_seconds: int = 10
    ai_reanalysis_cooldown_seconds: int = 60

    @field_validator("supabase_url")
    @classmethod
    def validate_supabase_url(cls, v: str) -> str:
        val = v.strip()
        if val and not (val.startswith("https://") or val.startswith("http://localhost")):
            raise ValueError("SUPABASE_URL must start with https:// (or http://localhost).")
        return val

    @property
    def effective_publishable_key(self) -> str:
        return (self.supabase_publishable_key or self.supabase_anon_key).strip()

    @property
    def effective_secret_key(self) -> str:
        return (self.supabase_secret_key or self.supabase_service_role_key).strip()

    def validate_required_supabase(self) -> list[str]:
        """Return list of missing required Supabase server-side settings."""
        missing: list[str] = []
        if not self.supabase_url.strip():
            missing.append("SUPABASE_URL")
        if not self.effective_secret_key:
            missing.append("SUPABASE_SECRET_KEY")
        if not self.supabase_jwt_secret.strip():
            missing.append("SUPABASE_JWT_SECRET")
        return missing


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings singleton."""
    return Settings()
