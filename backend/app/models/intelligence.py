import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import UUIDPrimaryKeyMixin


class AIAnalysis(Base, UUIDPrimaryKeyMixin):
    """Structured Phase 2 AI analysis snapshot (observed symptoms vs. inferred causes)."""

    __tablename__ = "ai_analyses"

    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    model_identifier: Mapped[str] = mapped_column(String(120), nullable=False)
    prompt_version: Mapped[str] = mapped_column(String(32), nullable=False, default="v1")
    classification: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    extracted_entities: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    potential_causes: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    analysis_summary: Mapped[str] = mapped_column(Text, nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class AIRecommendation(Base, UUIDPrimaryKeyMixin):
    """Grounded RAG resolution recommendation with citation traceability & human review status."""

    __tablename__ = "ai_recommendations"
    __table_args__ = (
        CheckConstraint(
            "evidence_status IN ('grounded', 'insufficient_evidence', 'verification_warning')",
            name="ck_ai_rec_evidence_status",
        ),
        CheckConstraint(
            "recommendation_status IN ('pending_review', 'accepted', 'partially_accepted', 'rejected')",
            name="ck_ai_rec_status",
        ),
    )

    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    analysis_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("ai_analyses.id", ondelete="SET NULL"), nullable=True
    )
    recommendation: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    supporting_evidence: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    evidence_status: Mapped[str] = mapped_column(String(32), nullable=False, default="grounded")
    recommendation_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending_review"
    )
    feedback_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class IncidentRelationship(Base, UUIDPrimaryKeyMixin):
    """Correlated incident hypothesis/confirmation edge between two incidents."""

    __tablename__ = "incident_relationships"
    __table_args__ = (
        CheckConstraint("source_incident_id <> related_incident_id", name="ck_rel_no_self"),
        CheckConstraint(
            "relationship_type IN ('duplicate', 'common_cause', 'cascade', 'historical_precedent')",
            name="ck_rel_type",
        ),
        CheckConstraint(
            "verification_status IN ('hypothesis', 'confirmed', 'dismissed')",
            name="ck_rel_verification_status",
        ),
        UniqueConstraint(
            "source_incident_id", "related_incident_id", "relationship_type", name="uq_inc_rel_edge"
        ),
    )

    source_incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    related_incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    relationship_type: Mapped[str] = mapped_column(String(32), nullable=False)
    similarity_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    correlation_signals: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="hypothesis"
    )
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class MajorIncidentCluster(Base, UUIDPrimaryKeyMixin):
    """Cluster of correlated active incidents representing a candidate or confirmed Major Incident."""

    __tablename__ = "major_incident_clusters"
    __table_args__ = (
        CheckConstraint(
            "status IN ('candidate', 'confirmed_major', 'dismissed', 'closed')",
            name="ck_cluster_status",
        ),
    )

    cluster_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    suspected_root_ci_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("configuration_items.id", ondelete="SET NULL"),
        nullable=True,
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="candidate")
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class ClusterMember(Base):
    """Association linking incidents to a MajorIncidentCluster."""

    __tablename__ = "cluster_members"

    cluster_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("major_incident_clusters.id", ondelete="CASCADE"),
        primary_key=True,
    )
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), primary_key=True
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
