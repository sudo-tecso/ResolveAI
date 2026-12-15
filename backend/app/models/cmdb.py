import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import UUIDPrimaryKeyMixin


class IncidentCategory(Base, UUIDPrimaryKeyMixin):
    """ITIL-aligned technical incident taxonomy."""

    __tablename__ = "incident_categories"

    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_categories.id", ondelete="SET NULL"), nullable=True
    )
    default_team: Mapped[str] = mapped_column(String(120), nullable=False, default="L2 Operations")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")


class ConfigurationItem(Base, UUIDPrimaryKeyMixin):
    """CMDB Configuration Item (database, API gateway, host, core banking module, etc.)."""

    __tablename__ = "configuration_items"
    __table_args__ = (
        CheckConstraint(
            "environment IN ('prod', 'uat', 'dr', 'dev')",
            name="ck_ci_environment",
        ),
        CheckConstraint(
            "criticality IN ('tier1', 'tier2', 'tier3', 'tier4')",
            name="ck_ci_criticality",
        ),
    )

    ci_identifier: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    ci_name: Mapped[str] = mapped_column(String(180), nullable=False)
    ci_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    environment: Mapped[str] = mapped_column(String(16), nullable=False, default="prod")
    criticality: Mapped[str] = mapped_column(String(16), nullable=False, default="tier1")
    owner_team: Mapped[str] = mapped_column(String(120), nullable=False, default="Core Banking Ops")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class CIRelationship(Base, UUIDPrimaryKeyMixin):
    """Directed dependency edge between Configuration Items for correlation & blast radius."""

    __tablename__ = "ci_relationships"
    __table_args__ = (
        UniqueConstraint("source_ci_id", "target_ci_id", "relationship_type", name="uq_ci_edge"),
        CheckConstraint("source_ci_id <> target_ci_id", name="ck_ci_no_self_loop"),
        CheckConstraint(
            "relationship_type IN ('depends_on', 'hosted_on', 'connects_to', 'replicates_to')",
            name="ck_ci_relationship_type",
        ),
    )

    source_ci_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("configuration_items.id", ondelete="CASCADE"), nullable=False
    )
    target_ci_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("configuration_items.id", ondelete="CASCADE"), nullable=False
    )
    relationship_type: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class IncidentModel(Base, UUIDPrimaryKeyMixin):
    """ITIL 4 repeatable Incident Model for common recurring failure classes."""

    __tablename__ = "incident_models"

    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_categories.id", ondelete="SET NULL"), nullable=True
    )
    pattern_summary: Mapped[str] = mapped_column(Text, nullable=False)
    standard_steps: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    category: Mapped[IncidentCategory | None] = relationship()
