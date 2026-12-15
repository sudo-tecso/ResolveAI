import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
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
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import UUIDPrimaryKeyMixin


class SwarmSession(Base, UUIDPrimaryKeyMixin):
    """ITIL 4 collaborative swarming workspace for complex/major incidents."""

    __tablename__ = "swarm_sessions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'resolved', 'closed')",
            name="ck_swarm_status",
        ),
    )

    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    lead_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")
    shared_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class SwarmParticipant(Base, UUIDPrimaryKeyMixin):
    """Specialist assigned to a SwarmSession with non-overlapping diagnostic focus."""

    __tablename__ = "swarm_participants"
    __table_args__ = (UniqueConstraint("swarm_id", "user_id", name="uq_swarm_participant"),)

    swarm_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("swarm_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    specialist_role: Mapped[str] = mapped_column(String(64), nullable=False)
    assigned_focus: Mapped[str] = mapped_column(Text, nullable=False, default="")
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class TechnicalDebtItem(Base, UUIDPrimaryKeyMixin):
    """Tracks temporary workarounds creating technical debt requiring permanent remediation."""

    __tablename__ = "technical_debt_items"
    __table_args__ = (
        CheckConstraint(
            "status IN ('open', 'in_progress', 'remediated', 'accepted_risk')",
            name="ck_tech_debt_status",
        ),
    )

    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    resolution_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("incident_resolutions.id", ondelete="SET NULL"),
        nullable=True,
    )
    configuration_item_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("configuration_items.id", ondelete="SET NULL"),
        nullable=True,
    )
    workaround_summary: Mapped[str] = mapped_column(Text, nullable=False)
    remediation_plan: Mapped[str] = mapped_column(Text, nullable=False, default="")
    recurrence_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="open")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class AuditLog(Base):
    """Append-only governance audit trail for banking compliance."""

    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_entity_timestamp", "entity_type", "entity_id", "timestamp"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    additional_metadata: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
