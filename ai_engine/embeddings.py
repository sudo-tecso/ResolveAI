import hashlib
from functools import lru_cache

from ai_engine.sanitizer import sanitize_text


def compute_content_hash(text: str) -> str:
    """Return deterministic SHA-256 hash of normalized embedding input text."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def build_incident_embedding_text(
    title: str,
    description: str,
    category: str = "",
    affected_system: str = "",
    root_cause: str = "",
    resolution_description: str = "",
) -> str:
    """Construct clean, sanitized text representation for semantic indexing."""
    parts = [
        f"Title: {sanitize_text(title)}",
        f"Category: {category}".strip(),
        f"System: {affected_system}".strip(),
        f"Symptoms: {sanitize_text(description)}",
    ]
    if root_cause:
        parts.append(f"Root Cause: {sanitize_text(root_cause)}")
    if resolution_description:
        parts.append(f"Resolution: {sanitize_text(resolution_description)}")
    return "\n".join(p for p in parts if p and not p.endswith(":"))


@lru_cache(maxsize=2)
def _load_model(model_name: str):
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(model_name)


def generate_embedding(text: str, model_name: str = "all-MiniLM-L6-v2") -> list[float]:
    """Generate a normalized 384-dimensional embedding vector using Sentence Transformers."""
    model = _load_model(model_name)
    vec = model.encode(sanitize_text(text), normalize_embeddings=True)
    return [float(x) for x in vec.tolist()]
