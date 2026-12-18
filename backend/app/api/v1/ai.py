from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Query, UploadFile, status
from pydantic import BaseModel, Field

from app.core.permissions import Permission
from app.core.security import AuthenticatedUser, require_permission
from app.repositories.supabase_repo import IncidentRepository
from app.services.ai_service import AIService
from app.services.audit import write_audit_log
from app.services.llm_gateway import get_llm_gateway

router = APIRouter(prefix="/ai", tags=["ai"])


class RecommendationStatusUpdate(BaseModel):
    status: Literal["Pending review", "Accepted", "Completed", "Rejected"]
    notes: str = Field(default="", max_length=500)


class RecommendationFeedbackCreate(BaseModel):
    feedback_type: Literal["useful", "not_useful", "incorrect", "incomplete"]
    comment: str = Field(default="", max_length=1000)


class CorrelationCreateRequest(BaseModel):
    incident_id: str = Field(min_length=1)
    related_incident_id: str = Field(min_length=1)
    relationship_type: str = Field(default="similar_symptoms", max_length=64)
    similarity_score: float = Field(default=0.0, ge=0.0, le=1.0)
    rationale: str = Field(min_length=3, max_length=1000)


class CorrelationReviewRequest(BaseModel):
    verification_status: Literal["suggested", "confirmed", "rejected"]
    rationale: str | None = Field(default=None, max_length=1000)


class HistoricalCSVImportRequest(BaseModel):
    csv_content: str = Field(min_length=10)


@router.get("/health")
def ai_health(_: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ))) -> dict:
    """Check local LLM gateway availability and model tag readiness."""
    ok, detail = get_llm_gateway().check_health()
    return {"ok": ok, "detail": detail}


@router.post("/smoke-test")
def ai_smoke_test(
    _: AuthenticatedUser = Depends(require_permission(Permission.AI_ANALYZE)),
) -> dict:
    """Execute a minimal non-sensitive smoke test against the configured Ollama model."""
    return get_llm_gateway().smoke_test()


@router.post("/analyze/{incident_id}", status_code=status.HTTP_202_ACCEPTED)
def trigger_analysis(
    incident_id: str,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(require_permission(Permission.AI_ANALYZE)),
) -> dict:
    """Queue asynchronous AI analysis for an incident (idempotent; enforces cooldown)."""
    inc = IncidentRepository.get_incident(incident_id)
    if not inc:
        from fastapi import HTTPException

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    job = AIService.enqueue_analysis_job(inc["id"], user.id, trigger_type="manual_retry")
    if not job.get("deduplicated"):
        background_tasks.add_task(AIService.execute_analysis_job, job["id"], inc["id"])
        write_audit_log(user.id, "Triggered AI analysis job", "AIAnalysisJob", job["id"])
    return job


@router.post("/reanalyze/{incident_id}", status_code=status.HTTP_202_ACCEPTED)
def trigger_reanalysis(
    incident_id: str,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(require_permission(Permission.AI_ANALYZE)),
) -> dict:
    """Permission-controlled re-analysis with active-job deduplication and cooldown enforcement."""
    inc = IncidentRepository.get_incident(incident_id)
    if not inc:
        from fastapi import HTTPException

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    job = AIService.enqueue_analysis_job(inc["id"], user.id, trigger_type="reanalysis")
    if not job.get("deduplicated"):
        background_tasks.add_task(AIService.execute_analysis_job, job["id"], inc["id"])
        write_audit_log(user.id, "Triggered AI re-analysis job", "AIAnalysisJob", job["id"])
    return job


@router.get("/jobs/{job_id}")
def get_job_status(
    job_id: str,
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> dict:
    """Retrieve durable AI job status, attempt count, timestamps, and safe error details."""
    return AIService.get_job_status(job_id)


@router.get("/incidents/{incident_id}/jobs")
def list_incident_jobs(
    incident_id: str,
    limit: int = Query(default=20, ge=1, le=100),
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> list[dict]:
    """List durable AI analysis jobs for an incident."""
    return AIService.list_incident_jobs(incident_id, limit=limit)


@router.get("/analysis/{incident_id}")
def get_analysis(
    incident_id: str,
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> dict:
    """Retrieve latest durable AI job, analysis, recommendations, and source evidence."""
    return AIService.get_latest_analysis_bundle(incident_id)


@router.get("/similar/{incident_id}")
def get_similar_incidents(
    incident_id: str,
    verified_only: bool = Query(default=True),
    top_k: int | None = Query(default=None, ge=1, le=20),
    category: str | None = Query(default=None),
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> list[dict]:
    """Retrieve semantically similar historical incidents from Supabase pgvector."""
    return AIService.get_similar_incidents(
        incident_id,
        verified_only=verified_only,
        top_k=top_k,
        category_filter=category,
    )


@router.patch("/recommendations/{rec_id}")
def update_recommendation(
    rec_id: str,
    payload: RecommendationStatusUpdate,
    user: AuthenticatedUser = Depends(require_permission(Permission.AI_FEEDBACK)),
) -> dict:
    """Update recommendation status and record engineer feedback."""
    return AIService.update_recommendation_status(rec_id, payload.status, payload.notes, user)


@router.post("/recommendations/{rec_id}/feedback", status_code=status.HTTP_201_CREATED)
def submit_recommendation_feedback(
    rec_id: str,
    payload: RecommendationFeedbackCreate,
    user: AuthenticatedUser = Depends(require_permission(Permission.AI_FEEDBACK)),
) -> dict:
    """Submit human evaluation feedback (useful/not_useful/incorrect/incomplete) with comment."""
    return AIService.submit_recommendation_feedback(
        rec_id, payload.feedback_type, payload.comment, user
    )


@router.get("/recommendations/{rec_id}/feedback")
def list_recommendation_feedback(
    rec_id: str,
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> list[dict]:
    """List evaluation feedback entries for a recommendation."""
    return AIService.list_recommendation_feedback(rec_id)


@router.get("/correlations")
def list_correlations(
    incident_id: str | None = Query(default=None),
    verification_status: Literal["suggested", "confirmed", "rejected"] | None = Query(default=None),
    _: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_READ)),
) -> list[dict]:
    """List incident correlation relationships with rationale and audit metadata."""
    return AIService.list_correlations(incident_id=incident_id, status_filter=verification_status)


@router.post("/correlations", status_code=status.HTTP_201_CREATED)
def create_correlation(
    payload: CorrelationCreateRequest,
    user: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_UPDATE)),
) -> dict:
    """Create a suggested incident correlation (rejects self-links and A-B/B-A duplicates)."""
    return AIService.create_correlation(
        incident_id=payload.incident_id,
        related_incident_id=payload.related_incident_id,
        relationship_type=payload.relationship_type,
        similarity_score=payload.similarity_score,
        rationale=payload.rationale,
        user=user,
    )


@router.post("/correlations/suggest/{incident_id}", status_code=status.HTTP_201_CREATED)
def suggest_correlations(
    incident_id: str,
    user: AuthenticatedUser = Depends(require_permission(Permission.AI_ANALYZE)),
) -> list[dict]:
    """Suggest candidate correlations from pgvector retrieval without auto-confirming."""
    return AIService.suggest_correlations(incident_id, user)


@router.patch("/correlations/{rel_id}")
def review_correlation(
    rel_id: str,
    payload: CorrelationReviewRequest,
    user: AuthenticatedUser = Depends(require_permission(Permission.INCIDENT_UPDATE)),
) -> dict:
    """Confirm or reject an incident correlation with rationale, actor, and audit timestamp."""
    return AIService.review_correlation(
        rel_id=rel_id,
        verification_status=payload.verification_status,
        rationale=payload.rationale,
        user=user,
    )


@router.post("/import-historical")
def import_historical(
    payload: HistoricalCSVImportRequest,
    user: AuthenticatedUser = Depends(require_permission(Permission.KNOWLEDGE_IMPORT)),
) -> dict:
    """Controlled CSV import of historical incidents (IT Manager / Administrator only)."""
    return AIService.import_historical_csv(payload.csv_content, user)


@router.post("/import-preview")
async def preview_historical_import(
    file: UploadFile = File(...),
    source_system: str = Form(default="legacy_itsm"),
    field_mapping: str = Form(default="{}"),
    mask_fields: str = Form(default="[]"),
    _: AuthenticatedUser = Depends(require_permission(Permission.KNOWLEDGE_IMPORT)),
) -> dict:
    """Stage and validate CSV/Excel historical incidents without committing to Supabase."""
    content = await file.read()
    return AIService.preview_historical_import(
        filename=file.filename or "import.csv",
        content=content,
        source_system=source_system,
        field_mapping_json=field_mapping,
        mask_fields_json=mask_fields,
    )


@router.post("/import-commit")
async def commit_historical_import(
    file: UploadFile = File(...),
    source_system: str = Form(default="legacy_itsm"),
    field_mapping: str = Form(default="{}"),
    mask_fields: str = Form(default="[]"),
    user: AuthenticatedUser = Depends(require_permission(Permission.KNOWLEDGE_IMPORT)),
) -> dict:
    """Commit validated CSV/Excel historical incidents with provenance and audit logging."""
    content = await file.read()
    return AIService.commit_historical_import(
        filename=file.filename or "import.csv",
        content=content,
        source_system=source_system,
        user=user,
        field_mapping_json=field_mapping,
        mask_fields_json=mask_fields,
    )
