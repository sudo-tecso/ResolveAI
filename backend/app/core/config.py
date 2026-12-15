from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application
    app_name: str = "ResolveAI"
    app_env: Literal["development", "staging", "production", "test"] = "development"
    debug: bool = False
    log_level: str = "INFO"
    api_v1_prefix: str = "/api/v1"

    # Database
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "resolveai"
    postgres_user: str = "resolveai"
    postgres_password: str = "change_me_local_dev_password"
    database_url: str = (
        "postgresql+asyncpg://resolveai:change_me_local_dev_password@localhost:5432/resolveai"
    )
    database_url_sync: str = (
        "postgresql+psycopg://resolveai:change_me_local_dev_password@localhost:5432/resolveai"
    )

    # Security & Authentication
    jwt_secret_key: str = Field(
        default="dev-only-insecure-secret-change-in-production-32bytes",
        min_length=32,
    )
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 30
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])

    # Embeddings
    embedding_provider: str = "sentence_transformers"
    embedding_model_name: str = "all-MiniLM-L6-v2"
    embedding_dimension: int = 384
    embedding_max_tokens: int = 256

    # Retrieval
    retrieval_top_k: int = 3
    retrieval_candidate_pool: int = 20
    retrieval_min_similarity: float = 0.55

    # LLM Gateway
    llm_provider: Literal["ollama", "hosted"] = "ollama"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "gemma3:270m"
    allow_external_llm: bool = False
    external_llm_base_url: str = ""
    external_llm_api_key: str = ""
    external_llm_model: str = ""


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings singleton."""
    return Settings()
