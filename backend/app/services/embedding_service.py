import time
from dataclasses import dataclass, field
from typing import Callable

from ai_engine.embeddings import (
    build_incident_embedding_text,
    compute_content_hash,
    generate_embedding,
)
from app.core.config import get_settings
from app.core.supabase import get_supabase_admin

INELIGIBLE_CLASSIFICATIONS = {"incomplete", "duplicate_merged"}


@dataclass
class BackfillReport:
    total_scanned: int = 0
    eligible_count: int = 0
    indexed_count: int = 0
    skipped_unchanged: int = 0
    skipped_ineligible: int = 0
    failed_count: int = 0
    dry_run: bool = False
    errors: list[str] = field(default_factory=list)


class EmbeddingService:
    """Manages local Sentence Transformers embeddings and Supabase pgvector storage."""

    @staticmethod
    def is_record_eligible(incident: dict) -> tuple[bool, str]:
        """Check whether an incident record is eligible for embedding generation."""
        title = (incident.get("title") or "").strip()
        desc = (incident.get("description") or "").strip()
        classification = incident.get("import_classification")
        if classification in INELIGIBLE_CLASSIFICATIONS:
            return False, f"ineligible classification: {classification}"
        if not title or len(desc) < 10:
            return False, "missing title or description < 10 chars"
        return True, "eligible"

    @staticmethod
    def validate_vector_dimension(vector: list[float], expected_dim: int) -> None:
        if len(vector) != expected_dim:
            raise ValueError(
                f"Embedding dimension mismatch: expected {expected_dim}, got {len(vector)}."
            )

    @staticmethod
    def upsert_incident_embedding(
        supabase_client,
        incident: dict,
        verified_resolution: dict | None = None,
        model_name: str | None = None,
        embedding_version: str | None = None,
        expected_dim: int | None = None,
        dry_run: bool = False,
    ) -> str:
        """Index or refresh an eligible incident embedding. Returns 'indexed' | 'unchanged' | 'ineligible'."""
        settings = get_settings()
        model = model_name or settings.embedding_model_name
        version = embedding_version or settings.embedding_version
        dim = expected_dim or settings.embedding_dimension

        eligible, _ = EmbeddingService.is_record_eligible(incident)
        if not eligible:
            return "ineligible"

        ci_name = (incident.get("configuration_items") or {}).get("name", "")
        is_verified = bool(verified_resolution and verified_resolution.get("is_verified"))
        source_type = "verified_resolution" if is_verified else "incident_record"

        text = build_incident_embedding_text(
            title=incident.get("title", ""),
            description=incident.get("description", ""),
            category=incident.get("category", ""),
            affected_system=ci_name,
            root_cause=verified_resolution.get("root_cause", "") if is_verified else "",
            resolution_description=(
                verified_resolution.get("resolution_description", "") if is_verified else ""
            ),
        )
        content_hash = compute_content_hash(text)

        existing = (
            supabase_client.table("incident_embeddings")
            .select("id, content_hash")
            .eq("incident_id", incident["id"])
            .eq("model_name", model)
            .eq("embedding_version", version)
            .eq("source_type", source_type)
            .limit(1)
            .execute()
        )
        if existing.data and existing.data[0].get("content_hash") == content_hash:
            return "unchanged"

        if dry_run:
            return "indexed"

        vector = generate_embedding(text, model_name=model)
        EmbeddingService.validate_vector_dimension(vector, dim)

        supabase_client.table("incident_embeddings").upsert(
            {
                "incident_id": incident["id"],
                "embedding": vector,
                "model_name": model,
                "embedding_version": version,
                "source_type": source_type,
                "content_hash": content_hash,
                "is_active": True,
            },
            on_conflict="incident_id,model_name,embedding_version,source_type",
        ).execute()
        return "indexed"

    @staticmethod
    def backfill_all(
        supabase_client=None,
        dry_run: bool = False,
        max_retries: int = 3,
        progress_cb: Callable[[str], None] | None = None,
    ) -> BackfillReport:
        """Batch-index all eligible incidents with dry-run support, progress, and retries."""
        sb = supabase_client or get_supabase_admin()
        incidents = (
            sb.table("incidents")
            .select("*, configuration_items(name)")
            .order("created_at")
            .execute()
            .data
            or []
        )
        resolutions = (
            sb.table("resolutions")
            .select("incident_id, root_cause, resolution_description, is_verified")
            .eq("is_verified", True)
            .execute()
            .data
            or []
        )
        verified_by_inc = {r["incident_id"]: r for r in resolutions}

        report = BackfillReport(total_scanned=len(incidents), dry_run=dry_run)
        for idx, inc in enumerate(incidents, start=1):
            num = inc.get("incident_number", inc.get("id"))
            verified_res = verified_by_inc.get(inc["id"])

            last_err: Exception | None = None
            outcome = "failed"
            for attempt in range(1, max_retries + 1):
                try:
                    outcome = EmbeddingService.upsert_incident_embedding(
                        supabase_client=sb,
                        incident=inc,
                        verified_resolution=verified_res,
                        dry_run=dry_run,
                    )
                    last_err = None
                    break
                except ValueError:
                    # Dimension or validation mismatch must not be retried
                    raise
                except Exception as exc:
                    last_err = exc
                    if attempt < max_retries:
                        time.sleep(0.05 * attempt)

            if last_err is not None:
                report.failed_count += 1
                report.errors.append(f"{num}: {last_err}")
                if progress_cb:
                    progress_cb(f"[{idx}/{report.total_scanned}] {num}: FAILED ({last_err})")
                continue

            if outcome == "ineligible":
                report.skipped_ineligible += 1
            elif outcome == "unchanged":
                report.eligible_count += 1
                report.skipped_unchanged += 1
            else:
                report.eligible_count += 1
                report.indexed_count += 1

            if progress_cb:
                mode_tag = " [DRY-RUN]" if dry_run else ""
                progress_cb(f"[{idx}/{report.total_scanned}] {num}: {outcome}{mode_tag}")

        return report
