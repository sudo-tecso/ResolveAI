import csv
import io
from dataclasses import dataclass, field
from typing import Literal

from ai_engine.embeddings import (
    build_incident_embedding_text,
    compute_content_hash,
    generate_embedding,
)
from ai_engine.sanitizer import sanitize_text

ImportClassification = Literal[
    "verified_resolved",
    "unverified_resolved",
    "open_in_progress",
    "duplicate_merged",
    "incomplete",
]

DEFAULT_FIELD_MAPPING: dict[str, str] = {
    "source_record_id": "source_record_id",
    "title": "title",
    "description": "description",
    "category": "category",
    "severity": "severity",
    "priority": "priority",
    "status": "status",
    "affected_system": "affected_system",
    "root_cause": "root_cause",
    "resolution_description": "resolution_description",
    "is_workaround": "is_workaround",
    "is_verified": "is_verified",
}

VALID_CATEGORIES = {"Application", "Database", "Authentication", "Network", "Capacity"}
VALID_SEVERITIES = {"Critical", "High", "Medium", "Low"}


@dataclass
class StagedImportRow:
    row_num: int
    source_system: str
    source_record_id: str
    title: str
    description: str
    category: str
    severity: str
    priority: str
    status: str
    affected_system: str
    root_cause: str
    resolution_description: str
    is_workaround: bool
    is_verified: bool
    classification: ImportClassification
    issues: list[str] = field(default_factory=list)


@dataclass
class ImportPreviewReport:
    source_system: str
    total_rows: int
    classification_counts: dict[str, int]
    errors: list[str]
    warnings: list[str]
    staged_rows: list[StagedImportRow]


def parse_tabular_bytes(filename: str, content: bytes) -> list[dict[str, str]]:
    """Parse CSV or Excel (.xlsx) bytes into a list of string-keyed dictionaries."""
    lower = filename.lower()
    if lower.endswith(".xlsx"):
        import openpyxl

        wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        ws = wb.active
        rows_iter = ws.iter_rows(values_only=True)
        headers = [str(h or "").strip() for h in next(rows_iter, ())]
        parsed: list[dict[str, str]] = []
        for values in rows_iter:
            if not any(v is not None and str(v).strip() for v in values):
                continue
            parsed.append(
                {
                    headers[i]: str(values[i] if values[i] is not None else "").strip()
                    for i in range(len(headers))
                    if headers[i]
                }
            )
        return parsed

    text = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))
    return [{k.strip(): (v or "").strip() for k, v in row.items() if k} for row in reader]


def parse_historical_csv(csv_content: str) -> list[dict]:
    """Legacy-compatible CSV parser returning normalized rows."""
    raw_rows = parse_tabular_bytes("import.csv", csv_content.encode("utf-8"))
    report = stage_historical_import(raw_rows)
    return [
        {
            "row_num": r.row_num,
            "source_record_id": r.source_record_id,
            "title": r.title,
            "description": r.description,
            "category": r.category,
            "severity": r.severity,
            "priority": r.priority,
            "status": r.status,
            "affected_system": r.affected_system,
            "root_cause": r.root_cause,
            "resolution_description": r.resolution_description,
            "is_workaround": r.is_workaround,
            "is_verified": r.is_verified,
            "classification": r.classification,
        }
        for r in report.staged_rows
        if r.classification != "incomplete"
    ]


def stage_historical_import(
    raw_rows: list[dict[str, str]],
    source_system: str = "legacy_itsm",
    field_mapping: dict[str, str] | None = None,
    mask_fields: list[str] | None = None,
    existing_source_ids: set[str] | None = None,
) -> ImportPreviewReport:
    """Validate, mask, deduplicate, and classify historical incident rows before DB commit."""
    mapping = {**DEFAULT_FIELD_MAPPING, **(field_mapping or {})}
    masked_cols = {c.strip() for c in (mask_fields or [])}
    seen_ids: set[str] = set(existing_source_ids or set())

    counts: dict[str, int] = {
        "verified_resolved": 0,
        "unverified_resolved": 0,
        "open_in_progress": 0,
        "duplicate_merged": 0,
        "incomplete": 0,
    }
    errors: list[str] = []
    warnings: list[str] = []
    staged: list[StagedImportRow] = []

    def _get(row: dict[str, str], target_key: str, default: str = "") -> str:
        src_col = mapping.get(target_key, target_key)
        val = row.get(src_col, default)
        if src_col in masked_cols and val:
            return "[MASKED_SENSITIVE_FIELD]"
        return sanitize_text(val)

    for idx, raw in enumerate(raw_rows, start=2):
        issues: list[str] = []
        src_id = _get(raw, "source_record_id") or f"ROW-{idx}"
        title = _get(raw, "title")
        description = _get(raw, "description")
        category = _get(raw, "category") or "Application"
        severity = _get(raw, "severity") or "Medium"
        priority = _get(raw, "priority") or "P3"
        status_val = _get(raw, "status") or "Open"
        affected_system = _get(raw, "affected_system")
        root_cause = _get(raw, "root_cause")
        resolution_desc = _get(raw, "resolution_description")
        is_workaround = _get(raw, "is_workaround", "false").lower() in ("true", "1", "yes")
        # Strict rule: ONLY explicit verification marks is_verified=True; status=Resolved never does.
        is_verified = _get(raw, "is_verified", "false").lower() in ("true", "1", "yes")

        if category not in VALID_CATEGORIES:
            issues.append(f"Row {idx}: invalid category '{category}', defaulted to Application.")
            category = "Application"
        if severity not in VALID_SEVERITIES:
            issues.append(f"Row {idx}: invalid severity '{severity}', defaulted to Medium.")
            severity = "Medium"

        is_resolved_status = status_val.lower() in ("resolved", "closed")
        if src_id in seen_ids:
            classification: ImportClassification = "duplicate_merged"
            warnings.append(f"Row {idx} ({src_id}): duplicate source_record_id; skipped/merged.")
        elif not title or len(description) < 10:
            classification = "incomplete"
            errors.append(f"Row {idx} ({src_id}): missing title or description < 10 chars.")
        elif is_resolved_status and not resolution_desc:
            classification = "incomplete"
            errors.append(f"Row {idx} ({src_id}): marked {status_val} but missing resolution_description.")
        elif is_resolved_status and is_verified:
            classification = "verified_resolved"
        elif is_resolved_status:
            classification = "unverified_resolved"
        else:
            classification = "open_in_progress"
            if is_verified:
                is_verified = False
                warnings.append(f"Row {idx} ({src_id}): open incident cannot be marked verified.")

        seen_ids.add(src_id)
        counts[classification] += 1
        staged.append(
            StagedImportRow(
                row_num=idx,
                source_system=source_system,
                source_record_id=src_id,
                title=title,
                description=description,
                category=category,
                severity=severity,
                priority=priority,
                status=status_val if status_val in ("Open", "Investigating", "Pending", "Resolved", "Closed") else "Open",
                affected_system=affected_system,
                root_cause=root_cause,
                resolution_description=resolution_desc,
                is_workaround=is_workaround,
                is_verified=is_verified,
                classification=classification,
                issues=issues,
            )
        )

    return ImportPreviewReport(
        source_system=source_system,
        total_rows=len(raw_rows),
        classification_counts=counts,
        errors=errors,
        warnings=warnings,
        staged_rows=staged,
    )


def index_incident_embedding(
    supabase_client,
    incident_id: str,
    title: str,
    description: str,
    category: str = "",
    affected_system: str = "",
    root_cause: str = "",
    resolution_description: str = "",
    model_name: str = "all-MiniLM-L6-v2",
    embedding_version: str = "v1",
    source_type: str = "incident_record",
) -> bool:
    """Idempotently compute and store an embedding in Supabase incident_embeddings."""
    text = build_incident_embedding_text(
        title=title,
        description=description,
        category=category,
        affected_system=affected_system,
        root_cause=root_cause,
        resolution_description=resolution_description,
    )
    content_hash = compute_content_hash(text)

    existing = (
        supabase_client.table("incident_embeddings")
        .select("id, content_hash")
        .eq("incident_id", incident_id)
        .eq("model_name", model_name)
        .eq("embedding_version", embedding_version)
        .eq("source_type", source_type)
        .limit(1)
        .execute()
    )
    if existing.data and existing.data[0].get("content_hash") == content_hash:
        return False

    vector = generate_embedding(text, model_name=model_name)
    supabase_client.table("incident_embeddings").upsert(
        {
            "incident_id": incident_id,
            "embedding": vector,
            "model_name": model_name,
            "embedding_version": embedding_version,
            "source_type": source_type,
            "content_hash": content_hash,
            "is_active": True,
        },
        on_conflict="incident_id,model_name,embedding_version,source_type",
    ).execute()
    return True
