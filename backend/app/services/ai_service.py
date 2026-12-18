from dataclasses import asdict
import json
import logging
import socket
import uuid
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException, status
from pydantic import ValidationError

from ai_engine.importer import (
    index_incident_embedding,
    parse_historical_csv,
    parse_tabular_bytes,
    stage_historical_import,
)
from ai_engine.rag import PROMPT_VERSION, RETRIEVAL_VERSION, run_rag_analysis
from app.core.config import get_settings
from app.core.security import AuthenticatedUser
from app.core.supabase import get_supabase_admin
from app.repositories.supabase_repo import IncidentRepository
from app.services.audit import write_audit_log
from app.services.retrieval_service import RetrievalService

logger = logging.getLogger("resolveai.ai_service")

ACTIVE_JOB_STATUSES = ("queued", "running")


def _parse_iso_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def classify_safe_job_error(exc: Exception) -> tuple[str, str, bool]:
    """Return (error_code, safe_user_facing_message, is_retryable) without leaking internals."""
    if isinstance(exc, (httpx.ConnectError, httpx.TimeoutException, ConnectionError, TimeoutError, socket.timeout)):
        return (
            "ollama_unavailable",
            "Local LLM service (Ollama) is currently unavailable or timed out. Retry scheduled.",
            True,
        )
    if isinstance(exc, HTTPException) and exc.status_code in (502, 503, 504):
        return (
            "ollama_unavailable",
            "Local LLM gateway is temporarily unavailable. Retry scheduled.",
            True,
        )
    msg_lower = str(exc).lower()
    if "ollama" in msg_lower or "connection refused" in msg_lower or "timed out" in msg_lower:
        return (
            "ollama_unavailable",
            "Local LLM service (Ollama) is currently unavailable or timed out. Retry scheduled.",
            True,
        )
    if isinstance(exc, ValueError) and "not found" in msg_lower:
        return ("incident_not_found", "Incident record was not found.", False)
    if isinstance(exc, (ValueError, ValidationError)):
        return (
            "invalid_model_output",
            "AI model returned malformed or unverified output.",
            True,
        )
    return (
        "analysis_error",
        "AI analysis could not be completed due to an internal processing error.",
        True,
    )


class AIService:
    """Coordinates durable async AI analysis jobs, RAG, feedback, and historical imports."""

    @staticmethod
    def _find_active_job(sb, incident_id: str) -> dict | None:
        rows = (
            sb.table("ai_analysis_jobs")
            .select("*")
            .eq("incident_id", incident_id)
            .in_("status", list(ACTIVE_JOB_STATUSES))
            .order("created_at", desc=True)
            .limit(1)
            .execute()
            .data
            or []
        )
        return rows[0] if rows else None

    @staticmethod
    def enqueue_analysis_job(
        incident_id: str,
        triggered_by: str | None,
        trigger_type: str = "auto_on_create",
    ) -> dict:
        settings = get_settings()
        sb = get_supabase_admin()
        now = datetime.now(timezone.utc)
        now_iso = now.isoformat()

        # 1. Idempotency: return existing active job instead of creating duplicates
        active = AIService._find_active_job(sb, incident_id)
        if active:
            return {**active, "deduplicated": True}

        # 2. Cooldown / rate limit for manual re-analysis or manual retry
        if trigger_type in ("reanalysis", "manual_retry") and settings.ai_reanalysis_cooldown_seconds > 0:
            recent = (
                sb.table("ai_analysis_jobs")
                .select("*")
                .eq("incident_id", incident_id)
                .order("created_at", desc=True)
                .limit(1)
                .execute()
                .data
                or []
            )
            if recent:
                last_job = recent[0]
                last_ts = _parse_iso_dt(last_job.get("completed_at") or last_job.get("created_at"))
                if last_ts is not None:
                    elapsed = (now - last_ts).total_seconds()
                    remaining = int(settings.ai_reanalysis_cooldown_seconds - elapsed)
                    if remaining > 0:
                        raise HTTPException(
                            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                            detail=f"AI re-analysis cooldown active. Please wait {remaining}s before retrying.",
                            headers={"Retry-After": str(remaining)},
                        )

        # 3. Insert durable queued job
        payload = {
            "incident_id": incident_id,
            "triggered_by": triggered_by,
            "trigger_type": trigger_type,
            "status": "queued",
            "model_name": settings.ollama_model,
            "attempt_count": 0,
            "max_attempts": settings.ai_job_max_attempts,
            "error_message": "",
            "last_error_code": "",
            "idempotency_key": f"{incident_id}:{trigger_type}",
            "updated_at": now_iso,
        }
        try:
            res = sb.table("ai_analysis_jobs").insert(payload).execute()
            created = (res.data or [{}])[0]
            return {**created, "deduplicated": False}
        except Exception as exc:
            # Handle race condition on partial unique index uq_ai_jobs_one_active_per_incident
            if "23505" in str(exc) or "uq_ai_jobs_one_active_per_incident" in str(exc):
                existing = AIService._find_active_job(sb, incident_id)
                if existing:
                    return {**existing, "deduplicated": True}
            raise

    @staticmethod
    def execute_analysis_job(
        job_id: str,
        incident_id: str,
        *,
        worker_id: str = "api-background",
        already_claimed: bool = False,
    ) -> None:
        """Durable job executor: claims atomically, runs pgvector + Ollama RAG, handles retries/safe errors."""
        settings = get_settings()
        sb = get_supabase_admin()
        now = datetime.now(timezone.utc)
        now_iso = now.isoformat()

        job_rows = (
            sb.table("ai_analysis_jobs")
            .select("*")
            .eq("id", job_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not job_rows:
            logger.warning("AI job %s not found; skipping.", job_id)
            return
        job = job_rows[0]

        # Idempotency guard: never re-run an already succeeded job
        if job.get("status") == "succeeded":
            return

        attempt_count = int(job.get("attempt_count") or 0)
        max_attempts = int(job.get("max_attempts") or settings.ai_job_max_attempts)

        if not already_claimed:
            if job.get("status") != "queued":
                return
            attempt_count += 1
            claimed_res = (
                sb.table("ai_analysis_jobs")
                .update(
                    {
                        "status": "running",
                        "attempt_count": attempt_count,
                        "started_at": job.get("started_at") or now_iso,
                        "heartbeat_at": now_iso,
                        "worker_id": worker_id,
                        "updated_at": now_iso,
                    }
                )
                .eq("id", job_id)
                .eq("status", "queued")
                .execute()
            )
            if not (claimed_res.data or []):
                # Another worker claimed it concurrently
                return
        else:
            if attempt_count == 0:
                attempt_count = 1

        try:
            incident = IncidentRepository.get_incident(incident_id)
            if not incident:
                raise ValueError(f"Incident {incident_id} not found.")

            # 1. Index incident symptom embedding (idempotent)
            ci_name = (incident.get("configuration_items") or {}).get("name", "")
            index_incident_embedding(
                supabase_client=sb,
                incident_id=incident["id"],
                title=incident.get("title", ""),
                description=incident.get("description", ""),
                category=incident.get("category", ""),
                affected_system=ci_name,
                model_name=settings.embedding_model_name,
                embedding_version=settings.embedding_version,
            )

            # 2. Retrieve similar historical incidents via pgvector RetrievalService
            sources = RetrievalService.search_similar_incidents(
                incident=incident,
                top_k=settings.retrieval_top_k,
                min_similarity=settings.retrieval_min_similarity,
                verified_only=False,
                supabase_client=sb,
            )

            # 3. Run LangChain + Ollama (gemma4:e4b) grounded RAG
            rag_out, rag_meta = run_rag_analysis(
                incident=incident,
                retrieved_records=sources,
                ollama_base_url=settings.ollama_base_url,
                model_name=settings.ollama_model,
                timeout_seconds=settings.ollama_timeout_seconds,
            )

            # 4. Persist ai_analyses, ai_recommendations, and ai_analysis_sources
            supporting_ids = [s["incident_id"] for s in sources if s.get("incident_id")]
            ana_res = (
                sb.table("ai_analyses")
                .insert(
                    {
                        "incident_id": incident["id"],
                        "job_id": job_id,
                        "summary": rag_out.incident_summary,
                        "classification": {
                            "domain": rag_out.domain,
                            "failure_mode": rag_out.failure_mode,
                            "suggested_priority": rag_out.suggested_priority,
                            "insufficient_evidence": rag_out.insufficient_evidence,
                        },
                        "potential_causes": [c.model_dump() for c in rag_out.potential_causes],
                        "supporting_incident_ids": supporting_ids,
                        "model_name": rag_meta.get("model_name", settings.ollama_model),
                        "prompt_version": rag_meta.get("prompt_version", PROMPT_VERSION),
                        "retrieval_version": rag_meta.get("retrieval_version", RETRIEVAL_VERSION),
                        "structured_output": rag_out.model_dump(),
                        "confidence_level": rag_out.confidence_level,
                        "limitations": rag_out.limitations,
                    }
                )
                .execute()
            )
            analysis = (ana_res.data or [{}])[0]
            analysis_id = analysis.get("id")

            if analysis_id and rag_out.recommended_checks:
                sb.table("ai_recommendations").insert(
                    [
                        {
                            "analysis_id": analysis_id,
                            "recommendation": rec.recommendation,
                            "supporting_evidence": rec.supporting_evidence,
                            "confidence": rec.confidence,
                            "status": "Pending review",
                        }
                        for rec in rag_out.recommended_checks
                    ]
                ).execute()

            if analysis_id and sources:
                sb.table("ai_analysis_sources").insert(
                    [
                        {
                            "analysis_id": analysis_id,
                            "source_incident_id": s["incident_id"],
                            "source_resolution_id": s.get("resolution_id"),
                            "similarity_score": s["similarity_score"],
                            "is_verified_snapshot": bool(s.get("is_verified", False)),
                            "embedding_model": settings.embedding_model_name,
                            "embedding_version": settings.embedding_version,
                        }
                        for s in sources
                    ]
                ).execute()

            done_iso = datetime.now(timezone.utc).isoformat()
            sb.table("ai_analysis_jobs").update(
                {
                    "status": "succeeded",
                    "completed_at": done_iso,
                    "error_message": "",
                    "last_error_code": "",
                    "updated_at": done_iso,
                }
            ).eq("id", job_id).execute()

        except Exception as exc:
            error_code, safe_message, is_retryable = classify_safe_job_error(exc)
            logger.error("AI analysis job %s failed (%s): %s", job_id, error_code, exc.__class__.__name__)
            err_now = datetime.now(timezone.utc)
            if is_retryable and attempt_count < max_attempts:
                backoff_secs = settings.ai_job_retry_base_seconds * (2 ** max(0, attempt_count - 1))
                next_retry = (err_now + timedelta(seconds=backoff_secs)).isoformat()
                sb.table("ai_analysis_jobs").update(
                    {
                        "status": "queued",
                        "next_retry_at": next_retry,
                        "last_error_code": error_code,
                        "error_message": safe_message,
                        "worker_id": "",
                        "updated_at": err_now.isoformat(),
                    }
                ).eq("id", job_id).execute()
            else:
                sb.table("ai_analysis_jobs").update(
                    {
                        "status": "failed",
                        "last_error_code": error_code,
                        "error_message": safe_message,
                        "completed_at": err_now.isoformat(),
                        "updated_at": err_now.isoformat(),
                    }
                ).eq("id", job_id).execute()

    @staticmethod
    def get_job_status(job_id: str) -> dict:
        sb = get_supabase_admin()
        rows = (
            sb.table("ai_analysis_jobs")
            .select("*")
            .eq("id", job_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AI analysis job not found.")
        return rows[0]

    @staticmethod
    def list_incident_jobs(incident_id: str, limit: int = 20) -> list[dict]:
        inc = IncidentRepository.get_incident(incident_id)
        if not inc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
        sb = get_supabase_admin()
        return (
            sb.table("ai_analysis_jobs")
            .select("*")
            .eq("incident_id", inc["id"])
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
            .data
            or []
        )

    @staticmethod
    def get_latest_analysis_bundle(incident_id: str) -> dict:
        inc = IncidentRepository.get_incident(incident_id)
        if not inc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
        sb = get_supabase_admin()
        jobs = (
            sb.table("ai_analysis_jobs")
            .select("*")
            .eq("incident_id", inc["id"])
            .order("created_at", desc=True)
            .limit(1)
            .execute()
            .data
            or []
        )
        analyses = (
            sb.table("ai_analyses")
            .select("*")
            .eq("incident_id", inc["id"])
            .order("created_at", desc=True)
            .limit(1)
            .execute()
            .data
            or []
        )
        analysis = analyses[0] if analyses else None
        recommendations: list[dict] = []
        sources: list[dict] = []
        if analysis:
            recommendations = (
                sb.table("ai_recommendations")
                .select("*")
                .eq("analysis_id", analysis["id"])
                .order("created_at")
                .execute()
                .data
                or []
            )
            sources = (
                sb.table("ai_analysis_sources")
                .select("*, incidents:source_incident_id(incident_number, title, category), resolutions:source_resolution_id(root_cause, resolution_description, is_verified)")
                .eq("analysis_id", analysis["id"])
                .order("similarity_score", desc=True)
                .execute()
                .data
                or []
            )

        return {
            "incident_id": inc["id"],
            "incident_number": inc["incident_number"],
            "latest_job": jobs[0] if jobs else None,
            "analysis": analysis,
            "recommendations": recommendations,
            "sources": sources,
        }

    @staticmethod
    def get_similar_incidents(
        incident_id: str,
        verified_only: bool = True,
        top_k: int | None = None,
        category_filter: str | None = None,
    ) -> list[dict]:
        inc = IncidentRepository.get_incident(incident_id)
        if not inc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
        return RetrievalService.search_similar_incidents(
            incident=inc,
            top_k=top_k,
            verified_only=verified_only,
            category_filter=category_filter,
        )

    @staticmethod
    def update_recommendation_status(
        rec_id: str, new_status: str, feedback_notes: str, user: AuthenticatedUser
    ) -> dict:
        sb = get_supabase_admin()
        res = (
            sb.table("ai_recommendations")
            .update({"status": new_status})
            .eq("id", rec_id)
            .execute()
        )
        if not res.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Recommendation not found."
            )
        feedback_map = {
            "Accepted": "accepted",
            "Completed": "useful",
            "Rejected": "irrelevant",
        }
        if new_status in feedback_map:
            sb.table("ai_recommendation_feedback").insert(
                {
                    "recommendation_id": rec_id,
                    "user_id": user.id,
                    "feedback_type": feedback_map[new_status],
                    "notes": feedback_notes,
                }
            ).execute()
        write_audit_log(user.id, f"Updated AI recommendation to {new_status}", "AIRecommendation", rec_id)
        return res.data[0]

    @staticmethod
    def import_historical_csv(csv_content: str, user: AuthenticatedUser) -> dict:
        settings = get_settings()
        sb = get_supabase_admin()
        rows = parse_historical_csv(csv_content)
        cis = IncidentRepository.list_configuration_items()
        ci_by_name = {c["name"].lower(): c["id"] for c in cis}

        imported = 0
        indexed = 0
        for row in rows:
            ci_id = ci_by_name.get(row["affected_system"].lower())
            inc = IncidentRepository.create_incident(
                {
                    "title": row["title"],
                    "description": row["description"],
                    "category": row["category"],
                    "severity": row["severity"],
                    "priority": row["priority"],
                    "status": "Resolved",
                    "configuration_item_id": ci_id,
                    "reported_by": user.id,
                    "resolved_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            imported += 1
            if row["root_cause"] or row["resolution_description"]:
                sb.table("resolutions").insert(
                    {
                        "incident_id": inc["id"],
                        "root_cause": row["root_cause"] or "Imported historical record",
                        "resolution_description": row["resolution_description"] or "See historical notes",
                        "is_workaround": row["is_workaround"],
                        "permanent_fix_status": "Pending" if row["is_workaround"] else "Complete",
                        "is_verified": row["is_verified"],
                        "verified_by": user.id if row["is_verified"] else None,
                        "verified_at": datetime.now(timezone.utc).isoformat() if row["is_verified"] else None,
                    }
                ).execute()
            did_index = index_incident_embedding(
                supabase_client=sb,
                incident_id=inc["id"],
                title=row["title"],
                description=row["description"],
                category=row["category"],
                affected_system=row["affected_system"],
                root_cause=row["root_cause"] if row["is_verified"] else "",
                resolution_description=row["resolution_description"] if row["is_verified"] else "",
                model_name=settings.embedding_model_name,
                embedding_version=settings.embedding_version,
            )
            if did_index:
                indexed += 1

        write_audit_log(user.id, f"Imported {imported} historical incidents", "KnowledgeImport", "csv")
        return {"imported_count": imported, "indexed_count": indexed}

    @staticmethod
    def _fetch_existing_source_ids(source_system: str) -> set[str]:
        sb = get_supabase_admin()
        res = (
            sb.table("incidents")
            .select("source_record_id")
            .eq("source_system", source_system)
            .execute()
        )
        return {
            r["source_record_id"]
            for r in (res.data or [])
            if r.get("source_record_id")
        }

    @staticmethod
    def preview_historical_import(
        filename: str,
        content: bytes,
        source_system: str,
        field_mapping_json: str = "{}",
        mask_fields_json: str = "[]",
    ) -> dict:
        raw_rows = parse_tabular_bytes(filename, content)
        mapping = json.loads(field_mapping_json) if field_mapping_json else {}
        mask_fields = json.loads(mask_fields_json) if mask_fields_json else []
        existing_ids = AIService._fetch_existing_source_ids(source_system)
        report = stage_historical_import(
            raw_rows=raw_rows,
            source_system=source_system,
            field_mapping=mapping,
            mask_fields=mask_fields,
            existing_source_ids=existing_ids,
        )
        return {
            "source_system": report.source_system,
            "total_rows": report.total_rows,
            "classification_counts": report.classification_counts,
            "errors": report.errors,
            "warnings": report.warnings,
            "staged_rows": [asdict(r) for r in report.staged_rows[:100]],
        }

    @staticmethod
    def commit_historical_import(
        filename: str,
        content: bytes,
        source_system: str,
        user: AuthenticatedUser,
        field_mapping_json: str = "{}",
        mask_fields_json: str = "[]",
    ) -> dict:
        settings = get_settings()
        sb = get_supabase_admin()
        raw_rows = parse_tabular_bytes(filename, content)
        mapping = json.loads(field_mapping_json) if field_mapping_json else {}
        mask_fields = json.loads(mask_fields_json) if mask_fields_json else []
        existing_ids = AIService._fetch_existing_source_ids(source_system)
        report = stage_historical_import(
            raw_rows=raw_rows,
            source_system=source_system,
            field_mapping=mapping,
            mask_fields=mask_fields,
            existing_source_ids=existing_ids,
        )

        batch_id = str(uuid.uuid4())
        cis = IncidentRepository.list_configuration_items()
        ci_by_name = {c["name"].lower(): c["id"] for c in cis}

        imported = 0
        indexed = 0
        for row in report.staged_rows:
            if row.classification in ("duplicate_merged", "incomplete"):
                continue
            ci_id = ci_by_name.get(row.affected_system.lower())
            inc = IncidentRepository.create_incident(
                {
                    "title": row.title,
                    "description": row.description,
                    "category": row.category,
                    "severity": row.severity,
                    "priority": row.priority,
                    "status": row.status,
                    "configuration_item_id": ci_id,
                    "reported_by": user.id,
                    "source_system": row.source_system,
                    "source_record_id": row.source_record_id,
                    "import_batch_id": batch_id,
                    "import_classification": row.classification,
                    "is_synthetic": True,
                    "resolved_at": datetime.now(timezone.utc).isoformat()
                    if row.classification in ("verified_resolved", "unverified_resolved")
                    else None,
                }
            )
            imported += 1

            if row.classification in ("verified_resolved", "unverified_resolved"):
                sb.table("resolutions").insert(
                    {
                        "incident_id": inc["id"],
                        "root_cause": row.root_cause or "Historical record (root cause not specified)",
                        "resolution_description": row.resolution_description,
                        "is_workaround": row.is_workaround,
                        "permanent_fix_status": "Pending" if row.is_workaround else "Complete",
                        "is_verified": row.is_verified,
                        "verified_by": user.id if row.is_verified else None,
                        "verified_at": datetime.now(timezone.utc).isoformat() if row.is_verified else None,
                    }
                ).execute()

            did_index = index_incident_embedding(
                supabase_client=sb,
                incident_id=inc["id"],
                title=row.title,
                description=row.description,
                category=row.category,
                affected_system=row.affected_system,
                root_cause=row.root_cause if row.is_verified else "",
                resolution_description=row.resolution_description if row.is_verified else "",
                model_name=settings.embedding_model_name,
                embedding_version=settings.embedding_version,
            )
            if did_index:
                indexed += 1

        write_audit_log(
            user.id,
            f"Committed historical import batch {batch_id} ({imported} rows)",
            "KnowledgeImport",
            batch_id,
        )
        return {
            "import_batch_id": batch_id,
            "source_system": report.source_system,
            "total_rows": report.total_rows,
            "imported_count": imported,
            "indexed_count": indexed,
            "classification_counts": report.classification_counts,
            "errors": report.errors,
            "warnings": report.warnings,
        }

    # -------------------------------------------------------------------------
    # Human-Supervised Evaluation Feedback (never automatic truth)
    # -------------------------------------------------------------------------
    @staticmethod
    def submit_recommendation_feedback(
        rec_id: str,
        feedback_type: str,
        comment: str,
        user: AuthenticatedUser,
    ) -> dict:
        sb = get_supabase_admin()
        existing = (
            sb.table("ai_recommendations")
            .select("id")
            .eq("id", rec_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recommendation not found.")

        res = (
            sb.table("ai_recommendation_feedback")
            .insert(
                {
                    "recommendation_id": rec_id,
                    "user_id": user.id,
                    "feedback_type": feedback_type,
                    "notes": comment.strip(),
                    "is_evaluation_only": True,
                }
            )
            .execute()
        )
        created = (res.data or [{}])[0]
        write_audit_log(
            user.id,
            f"Submitted AI evaluation feedback ({feedback_type})",
            "AIRecommendationFeedback",
            created.get("id") or rec_id,
        )
        return {
            **created,
            "evaluation_notice": "Feedback recorded for AI evaluation only; does not auto-verify resolutions.",
        }

    @staticmethod
    def list_recommendation_feedback(rec_id: str) -> list[dict]:
        sb = get_supabase_admin()
        return (
            sb.table("ai_recommendation_feedback")
            .select("*, profiles:user_id(full_name, email)")
            .eq("recommendation_id", rec_id)
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )

    # -------------------------------------------------------------------------
    # Human-Supervised Incident Correlation (suggested / confirmed / rejected)
    # -------------------------------------------------------------------------
    @staticmethod
    def list_correlations(
        incident_id: str | None = None,
        status_filter: str | None = None,
    ) -> list[dict]:
        sb = get_supabase_admin()
        resolved_inc_id: str | None = None
        if incident_id:
            inc = IncidentRepository.get_incident(incident_id)
            if not inc:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
            resolved_inc_id = inc["id"]

        rows = (
            sb.table("incident_relationships")
            .select("*")
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )
        filtered = []
        for row in rows:
            if resolved_inc_id and row.get("incident_id") != resolved_inc_id and row.get("related_incident_id") != resolved_inc_id:
                continue
            if status_filter and row.get("verification_status") != status_filter:
                continue
            inc_a = IncidentRepository.get_incident(row["incident_id"]) if row.get("incident_id") else None
            inc_b = IncidentRepository.get_incident(row["related_incident_id"]) if row.get("related_incident_id") else None
            filtered.append(
                {
                    **row,
                    "incident": {
                        "id": inc_a["id"],
                        "incident_number": inc_a.get("incident_number"),
                        "title": inc_a.get("title"),
                        "category": inc_a.get("category"),
                        "affected_system": (inc_a.get("configuration_items") or {}).get("name"),
                    }
                    if inc_a
                    else None,
                    "related_incident": {
                        "id": inc_b["id"],
                        "incident_number": inc_b.get("incident_number"),
                        "title": inc_b.get("title"),
                        "category": inc_b.get("category"),
                        "affected_system": (inc_b.get("configuration_items") or {}).get("name"),
                    }
                    if inc_b
                    else None,
                }
            )
        return filtered

    @staticmethod
    def _pair_exists(sb, id_a: str, id_b: str) -> bool:
        rows = sb.table("incident_relationships").select("id, incident_id, related_incident_id").execute().data or []
        pair = {id_a, id_b}
        return any({r.get("incident_id"), r.get("related_incident_id")} == pair for r in rows)

    @staticmethod
    def create_correlation(
        incident_id: str,
        related_incident_id: str,
        relationship_type: str,
        similarity_score: float,
        rationale: str,
        user: AuthenticatedUser,
    ) -> dict:
        inc_a = IncidentRepository.get_incident(incident_id)
        inc_b = IncidentRepository.get_incident(related_incident_id)
        if not inc_a or not inc_b:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or both incidents were not found.")

        if inc_a["id"] == inc_b["id"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="An incident cannot be correlated with itself.",
            )

        sb = get_supabase_admin()
        if AIService._pair_exists(sb, inc_a["id"], inc_b["id"]):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A correlation relationship between these two incidents already exists.",
            )

        now_iso = datetime.now(timezone.utc).isoformat()
        payload = {
            "incident_id": inc_a["id"],
            "related_incident_id": inc_b["id"],
            "relationship_type": relationship_type or "similar_symptoms",
            "similarity_score": round(float(similarity_score), 4),
            "verification_status": "suggested",
            "rationale": rationale.strip(),
            "created_by": user.id,
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        try:
            res = sb.table("incident_relationships").insert(payload).execute()
        except Exception as exc:
            if "23505" in str(exc) or "uq_incident_pair" in str(exc):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="A correlation relationship between these two incidents already exists.",
                ) from exc
            raise

        created = (res.data or [{}])[0]
        write_audit_log(
            user.id,
            f"Suggested incident correlation ({inc_a.get('incident_number')} <-> {inc_b.get('incident_number')})",
            "IncidentRelationship",
            created.get("id") or inc_a["id"],
        )
        return created

    @staticmethod
    def suggest_correlations(incident_id: str, user: AuthenticatedUser) -> list[dict]:
        inc = IncidentRepository.get_incident(incident_id)
        if not inc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
        sb = get_supabase_admin()
        matches = RetrievalService.search_similar_incidents(
            incident=inc,
            top_k=5,
            verified_only=False,
            supabase_client=sb,
        )
        created_items: list[dict] = []
        for match in matches:
            rel_id = match.get("incident_id")
            if not rel_id or rel_id == inc["id"]:
                continue
            if AIService._pair_exists(sb, inc["id"], rel_id):
                continue
            rationale = (
                f"Semantic retrieval candidate (ranking score {match['similarity_score']:.2f}) "
                f"on {match.get('affected_system', 'shared system')}: {match.get('title', '')}"
            )
            created = AIService.create_correlation(
                incident_id=inc["id"],
                related_incident_id=rel_id,
                relationship_type="similar_symptoms",
                similarity_score=float(match.get("similarity_score", 0.0)),
                rationale=rationale,
                user=user,
            )
            created_items.append(created)
        return created_items

    @staticmethod
    def review_correlation(
        rel_id: str,
        verification_status: str,
        rationale: str | None,
        user: AuthenticatedUser,
    ) -> dict:
        sb = get_supabase_admin()
        existing = (
            sb.table("incident_relationships")
            .select("*")
            .eq("id", rel_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident relationship not found.")

        now_iso = datetime.now(timezone.utc).isoformat()
        updates: dict = {
            "verification_status": verification_status,
            "reviewed_by": user.id,
            "reviewed_at": now_iso,
            "updated_at": now_iso,
        }
        if rationale is not None and rationale.strip():
            updates["rationale"] = rationale.strip()

        res = (
            sb.table("incident_relationships")
            .update(updates)
            .eq("id", rel_id)
            .execute()
        )
        updated = (res.data or [{}])[0]
        write_audit_log(
            user.id,
            f"Marked incident correlation as {verification_status}",
            "IncidentRelationship",
            rel_id,
        )
        return updated
