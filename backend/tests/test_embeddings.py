import pytest

from ai_engine.embeddings import build_incident_embedding_text, compute_content_hash
from app.services.embedding_service import EmbeddingService


class _FakeTableQuery:
    def __init__(self, rows: list[dict], upsert_log: list[dict] | None = None):
        self._rows = rows
        self._upsert_log = upsert_log
        self._filters: list[tuple[str, object]] = []

    def select(self, *_):
        return self

    def eq(self, col: str, val: object):
        self._filters.append((col, val))
        return self

    def order(self, *_):
        return self

    def limit(self, *_):
        return self

    def upsert(self, payload: dict, on_conflict: str = ""):
        if self._upsert_log is not None:
            self._upsert_log.append(payload)
        return self

    def execute(self):
        data = [
            r
            for r in self._rows
            if all(r.get(k) == v for k, v in self._filters)
        ]

        class _Res:
            pass

        res = _Res()
        res.data = data
        return res


class _FakeSupabase:
    def __init__(self, incidents: list[dict], resolutions: list[dict], embeddings: list[dict]):
        self.incidents = incidents
        self.resolutions = resolutions
        self.embeddings = embeddings
        self.upserts: list[dict] = []

    def table(self, name: str):
        if name == "incidents":
            return _FakeTableQuery(self.incidents)
        if name == "resolutions":
            return _FakeTableQuery(self.resolutions)
        if name == "incident_embeddings":
            return _FakeTableQuery(self.embeddings, self.upserts)
        raise KeyError(name)


def test_dimension_mismatch_raises_value_error(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.embedding_service.generate_embedding",
        lambda text, model_name="all-MiniLM-L6-v2": [0.1] * 384,
    )
    sb = _FakeSupabase(incidents=[], resolutions=[], embeddings=[])
    inc = {"id": "inc-1", "title": "Gateway timeout", "description": "HTTP 504 errors during burst."}

    with pytest.raises(ValueError, match="dimension mismatch"):
        EmbeddingService.upsert_incident_embedding(
            supabase_client=sb,
            incident=inc,
            expected_dim=768,  # Mismatch vs 384
        )


def test_ineligible_and_missing_data_skipped() -> None:
    sb = _FakeSupabase(incidents=[], resolutions=[], embeddings=[])
    assert (
        EmbeddingService.upsert_incident_embedding(
            sb, {"id": "1", "title": "", "description": "short"}
        )
        == "ineligible"
    )
    assert (
        EmbeddingService.upsert_incident_embedding(
            sb,
            {
                "id": "2",
                "title": "Incomplete row",
                "description": "Valid length description here.",
                "import_classification": "incomplete",
            },
        )
        == "ineligible"
    )


def test_duplicate_processing_skips_unchanged_and_refreshes_on_change(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.embedding_service.generate_embedding",
        lambda text, model_name="all-MiniLM-L6-v2": [0.05] * 384,
    )
    inc = {
        "id": "inc-1",
        "incident_number": "INC-0042",
        "title": "SWIFT Latency Spike",
        "description": "p99 latency above 2400ms during morning clearing.",
        "category": "Application",
        "configuration_items": {"name": "Core Settlement API"},
    }
    text = build_incident_embedding_text(
        title=inc["title"],
        description=inc["description"],
        category=inc["category"],
        affected_system="Core Settlement API",
    )
    existing_hash = compute_content_hash(text)

    sb = _FakeSupabase(
        incidents=[inc],
        resolutions=[],
        embeddings=[
            {
                "id": "emb-1",
                "incident_id": "inc-1",
                "model_name": "all-MiniLM-L6-v2",
                "embedding_version": "v1",
                "source_type": "incident_record",
                "content_hash": existing_hash,
            }
        ],
    )
    # Unchanged content -> skipped
    assert EmbeddingService.upsert_incident_embedding(sb, inc) == "unchanged"
    assert len(sb.upserts) == 0

    # Changed description -> refreshed
    inc["description"] = "Updated symptom description with ORA-00020 error."
    assert EmbeddingService.upsert_incident_embedding(sb, inc) == "indexed"
    assert len(sb.upserts) == 1
    assert len(sb.upserts[0]["embedding"]) == 384


def test_backfill_dry_run_and_retry_behavior(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.embedding_service.generate_embedding",
        lambda text, model_name="all-MiniLM-L6-v2": [0.02] * 384,
    )
    incidents = [
        {"id": "inc-1", "incident_number": "INC-0042", "title": "Gateway spike", "description": "HTTP 504 errors during burst.", "category": "Application"},
        {"id": "inc-2", "incident_number": "INC-0043", "title": "", "description": "bad", "category": "Application"},
    ]
    sb = _FakeSupabase(incidents=incidents, resolutions=[], embeddings=[])
    progress: list[str] = []

    dry_report = EmbeddingService.backfill_all(sb, dry_run=True, progress_cb=progress.append)
    assert dry_report.total_scanned == 2
    assert dry_report.indexed_count == 1
    assert dry_report.skipped_ineligible == 1
    assert len(sb.upserts) == 0
    assert any("[DRY-RUN]" in line for line in progress)

    live_report = EmbeddingService.backfill_all(sb, dry_run=False)
    assert live_report.indexed_count == 1
    assert len(sb.upserts) == 1
