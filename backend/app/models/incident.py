import uuid
from datetime import datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, TSVECTOR, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin


class Incident(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Core ITIL 4 Incident record (single source of truth for active and historical records)."""

    __tablename__ = "incidents"
    __table_args__ = (
        CheckConstraint(
            "severity IN ('sev1', 'sev2', 'sev3', 'sev4')",
            name="ck_incident_severity",
        ),
        CheckConstraint(
            "priority IN ('p1', 'p2', 'p3', 'p4')",
            name="ck_incident_priority",
        ),
        CheckConstraint(
            "impact_level IN ('critical', 'high', 'medium', 'low')",
            name="ck_incident_impact_level",
        ),
        CheckConstraint(
            "status IN ('detected', 'registered', 'classified', 'diagnosing', 'swarming', 'resolved', 'closed')",
            name="ck_incident_status",
        ),
        Index("ix_incidents_status_severity_created", "status", "severity", "created_at"),
        Index("ix_incidents_search_tsv", "search_tsv", postgresql_using="gin"),
    )

    incident_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    sanitized_description: Mapped[str] = mapped_column(Text, nullable=False, default="")

    category_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("incident_categories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    severity: Mapped[str] = mapped_column(String(16), nullable=False, default="sev3")
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="p3")
    impact_level: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    current_impact: Mapped[str] = mapped_column(Text, nullable=False, default="")
    future_impact: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="registered")

    configuration_item_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("configuration_items.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    unaffected_ci_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("configuration_items.id", ondelete="SET NULL"),
        nullable=True,
    )
    affected_service: Mapped[str] = mapped_column(String(180), nullable=False, default="")
    incident_model_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_models.id", ondelete="SET NULL"), nullable=True
    )
    source_system: Mapped[str] = mapped_column(String(64), nullable=False, default="manual")
    error_signatures: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)

    time_first_symptom: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    time_last_good_function: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    reported_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    assigned_to: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    search_tsv: Mapped[str | None] = mapped_column(TSVECTOR, nullable=True)

    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    resolution: Mapped["IncidentResolution | None"] = relationship(
        back_populates="incident", uselist=False, cascade="all, delete-orphan"
    )
    investigations: Mapped[list["IncidentInvestigation"]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    embeddings: Mapped[list["IncidentEmbedding"]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )


class IncidentInvestigation(Base, UUIDPrimaryKeyMixin):
    """Concurrent ITIL 4 investigation timeline entry (notes, hypotheses, experiments)."""

    __tablename__ = "incident_investigations"
    __table_args__ = (
        CheckConstraint(
            "entry_type IN ('note', 'hypothesis', 'experiment_result', 'escalation')",
            name="ck_investigation_entry_type",
        ),
    )

    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    investigator_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    entry_type: Mapped[str] = mapped_column(String(32), nullable=False, default="note")
    investigation_notes: Mapped[str] = mapped_column(Text, nullable=False)
    diagnostic_findings: Mapped[str] = mapped_column(Text, nullable=False, default="")
    action_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    action_completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    incident: Mapped[Incident] = relationship(back_populates="investigations")


class IncidentResolution(Base, UUIDPrimaryKeyMixin):
    """Verified resolution record and knowledge promotion state for an incident."""

    __tablename__ = "incident_resolutions"
    __table_args__ = (
        CheckConstraint(
            "resolution_status IN ('proposed', 'applied', 'confirmed', 'reopened')",
            name="ck_resolution_status",
        ),
        CheckConstraint(
            "permanent_fix_status IN ('not_required', 'pending', 'in_progress', 'completed')",
            name="ck_permanent_fix_status",
        ),
        CheckConstraint(
            "knowledge_status IN ('draft', 'verified', 'retired')",
            name="ck_knowledge_status",
        ),
    )

    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    root_cause: Mapped[str] = mapped_column(Text, nullable=False)
    resolution_description: Mapped[str] = mapped_column(Text, nullable=False)
    resolution_steps: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    resolution_status: Mapped[str] = mapped_column(String(24), nullable=False, default="applied")
    workaround_applied: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    permanent_fix_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="not_required"
    )
    knowledge_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="draft", index=True
    )
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    incident: Mapped[Incident] = relationship(back_populates="resolution")


class IncidentEmbedding(Base, UUIDPrimaryKeyMixin):
    """pgvector embedding storage separated by chunk_type and embedding_model."""

    __tablename__ = "incident_embeddings"
    __table_args__ = (
        UniqueConstraint(
            "incident_id", "chunk_type", "embedding_model", name="uq_incident_embedding_model_chunk"
        ),
        CheckConstraint(
            "chunk_type IN ('symptom', 'resolution')",
            name="ck_embedding_chunk_type",
        ),
        Index(
            "ix_incident_embeddings_hnsw_cosine",
            "embedding",
            postgresql_using="hnsw",
            postgresql_with={"m": 16, "ef_construction": 64},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )

    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    chunk_type: Mapped[str] = mapped_column(String(24), nullable=False, default="symptom")
    embedding_model: Mapped[str] = mapped_column(String(120), nullable=False)
    embedding_dim: Mapped[int] = mapped_column(Integer, nullable=False, default=384)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    sanitized_text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(384), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    incident: Mapped[Incident] = relationship(back_populates="embeddings")
