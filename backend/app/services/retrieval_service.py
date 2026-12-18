from dataclasses import dataclass

from ai_engine.embeddings import build_incident_embedding_text, generate_embedding
from ai_engine.sanitizer import sanitize_text
from app.core.config import get_settings
from app.core.supabase import get_supabase_admin

RANKING_SIGNAL_NOTE = (
    "Cosine similarity is a semantic ranking signal only, not root-cause probability."
)


@dataclass
class RetrievedSourceItem:
    incident_id: str
    incident_number: str
    title: str
    category: str
    affected_system: str
    safe_excerpt: str
    similarity_score: float
    ranking_note: str
    is_verified: bool
    is_workaround: bool
    verification_label: str
    citable_as_confirmed_solution: bool
    resolution_id: str | None
    root_cause: str | None
    resolution_description: str | None


def _safe_excerpt(text: str, max_len: int = 240) -> str:
    cleaned = sanitize_text(text)
    if len(cleaned) <= max_len:
        return cleaned
    return cleaned[: max_len - 3].rstrip() + "..."


def format_retrieved_row(row: dict) -> dict:
    """Normalize a raw pgvector RPC row with explicit verification and safety labels."""
    has_resolution = bool(row.get("resolution_id") or row.get("resolution_description"))
    is_verified = bool(row.get("is_verified", False))
    is_workaround = bool(row.get("is_workaround", False))

    if is_verified:
        label = "Confirmed Solution (Verified)"
    elif has_resolution and is_workaround:
        label = "Unverified Workaround"
    elif has_resolution:
        label = "Unverified Resolution"
    else:
        label = "No Resolution Recorded"

    return {
        "incident_id": row["incident_id"],
        "incident_number": row["incident_number"],
        "title": sanitize_text(row.get("title", "")),
        "category": row.get("category", ""),
        "affected_system": row.get("affected_system", "Unassigned CI"),
        "safe_excerpt": _safe_excerpt(row.get("description", "")),
        "similarity_score": round(float(row.get("similarity_score", 0.0)), 4),
        "ranking_note": RANKING_SIGNAL_NOTE,
        "is_verified": is_verified,
        "is_workaround": is_workaround,
        "verification_label": label,
        "citable_as_confirmed_solution": is_verified,
        "resolution_id": row.get("resolution_id"),
        "root_cause": sanitize_text(row.get("root_cause") or "") or None,
        "resolution_description": sanitize_text(row.get("resolution_description") or "") or None,
    }


class RetrievalService:
    """Semantic retrieval via Supabase pgvector with metadata filters and verification safety."""

    @staticmethod
    def search_similar_incidents(
        incident: dict,
        top_k: int | None = None,
        min_similarity: float | None = None,
        verified_only: bool = True,
        category_filter: str | None = None,
        ci_filter: str | None = None,
        supabase_client=None,
    ) -> list[dict]:
        settings = get_settings()
        sb = supabase_client or get_supabase_admin()
        k = top_k if top_k is not None else settings.retrieval_top_k
        min_sim = min_similarity if min_similarity is not None else settings.retrieval_min_similarity

        ci_name = (incident.get("configuration_items") or {}).get("name", "")
        query_text = build_incident_embedding_text(
            title=incident.get("title", ""),
            description=incident.get("description", ""),
            category=incident.get("category", ""),
            affected_system=ci_name,
        )
        query_vec = generate_embedding(query_text, model_name=settings.embedding_model_name)

        res = sb.rpc(
            "match_incident_embeddings",
            {
                "query_embedding": query_vec,
                "match_count": k,
                "min_similarity": min_sim,
                "verified_only": verified_only,
                "active_model": settings.embedding_model_name,
                "exclude_incident_id": incident.get("id"),
                "category_filter": category_filter,
                "ci_filter": ci_filter,
            },
        ).execute()

        return [format_retrieved_row(r) for r in (res.data or [])]
