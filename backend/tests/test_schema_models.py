from fastapi.testclient import TestClient

import app.models  # noqa: F401
from app.core.config import get_settings
from app.core.database import Base
from app.main import app


EXPECTED_TABLES = {
    "roles",
    "users",
    "user_sessions",
    "incident_categories",
    "configuration_items",
    "ci_relationships",
    "incident_models",
    "incidents",
    "incident_investigations",
    "incident_resolutions",
    "incident_embeddings",
    "ai_analyses",
    "ai_recommendations",
    "incident_relationships",
    "major_incident_clusters",
    "cluster_members",
    "swarm_sessions",
    "swarm_participants",
    "technical_debt_items",
    "audit_logs",
}


def test_all_expected_tables_registered() -> None:
    assert EXPECTED_TABLES.issubset(set(Base.metadata.tables.keys()))
    assert len(Base.metadata.tables) == len(EXPECTED_TABLES)


def test_embedding_dimension_matches_settings() -> None:
    settings = get_settings()
    emb_table = Base.metadata.tables["incident_embeddings"]
    emb_col = emb_table.c.embedding
    assert settings.embedding_dimension == 384
    assert emb_col.type.dim == settings.embedding_dimension


def test_hnsw_and_fts_indexes_defined() -> None:
    emb_indexes = {idx.name for idx in Base.metadata.tables["incident_embeddings"].indexes}
    inc_indexes = {idx.name for idx in Base.metadata.tables["incidents"].indexes}
    assert "ix_incident_embeddings_hnsw_cosine" in emb_indexes
    assert "ix_incidents_search_tsv" in inc_indexes


def test_health_endpoint_registered() -> None:
    paths = {route.path for route in app.routes}
    assert "/api/v1/health" in paths


def test_health_endpoint_degrades_gracefully_without_db(monkeypatch) -> None:
    async def fake_db_health():
        return False, "connection refused"

    monkeypatch.setattr("app.main.check_database_health", fake_db_health)
    client = TestClient(app)
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "degraded"
    assert body["embedding_model"] == "all-MiniLM-L6-v2"
