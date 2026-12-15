"""Initial ResolveAI PostgreSQL + pgvector schema.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-15 22:56:00+00:00

"""
from typing import Sequence, Union

import pgvector.sqlalchemy
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")

    # 1. Roles
    op.create_table(
        "roles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("role_name", sa.String(64), nullable=False, unique=True),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("permissions", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # 2. Users
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("full_name", sa.String(160), nullable=False),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("roles.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("department", sa.String(120), nullable=False, server_default="IT Operations"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    # 3. User Sessions
    op.create_table(
        "user_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token_jti", sa.String(128), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])
    op.create_index("ix_user_sessions_token_jti", "user_sessions", ["token_jti"], unique=True)

    # 4. Incident Categories
    op.create_table(
        "incident_categories",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False, unique=True),
        sa.Column("parent_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incident_categories.id", ondelete="SET NULL"), nullable=True),
        sa.Column("default_team", sa.String(120), nullable=False, server_default="L2 Operations"),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
    )

    # 5. Configuration Items
    op.create_table(
        "configuration_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("ci_identifier", sa.String(80), nullable=False, unique=True),
        sa.Column("ci_name", sa.String(180), nullable=False),
        sa.Column("ci_type", sa.String(80), nullable=False),
        sa.Column("environment", sa.String(16), nullable=False, server_default="prod"),
        sa.Column("criticality", sa.String(16), nullable=False, server_default="tier1"),
        sa.Column("owner_team", sa.String(120), nullable=False, server_default="Core Banking Ops"),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("environment IN ('prod', 'uat', 'dr', 'dev')", name="ck_ci_environment"),
        sa.CheckConstraint("criticality IN ('tier1', 'tier2', 'tier3', 'tier4')", name="ck_ci_criticality"),
    )
    op.create_index("ix_configuration_items_ci_identifier", "configuration_items", ["ci_identifier"], unique=True)
    op.create_index("ix_configuration_items_ci_type", "configuration_items", ["ci_type"])

    # 6. CI Relationships
    op.create_table(
        "ci_relationships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("source_ci_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("configuration_items.id", ondelete="CASCADE"), nullable=False),
        sa.Column("target_ci_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("configuration_items.id", ondelete="CASCADE"), nullable=False),
        sa.Column("relationship_type", sa.String(32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("source_ci_id", "target_ci_id", "relationship_type", name="uq_ci_edge"),
        sa.CheckConstraint("source_ci_id <> target_ci_id", name="ck_ci_no_self_loop"),
        sa.CheckConstraint(
            "relationship_type IN ('depends_on', 'hosted_on', 'connects_to', 'replicates_to')",
            name="ck_ci_relationship_type",
        ),
    )

    # 7. Incident Models
    op.create_table(
        "incident_models",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(150), nullable=False, unique=True),
        sa.Column("category_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incident_categories.id", ondelete="SET NULL"), nullable=True),
        sa.Column("pattern_summary", sa.Text(), nullable=False),
        sa.Column("standard_steps", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # 8. Incidents
    op.create_table(
        "incidents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("incident_number", sa.String(40), nullable=False, unique=True),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("sanitized_description", sa.Text(), nullable=False, server_default=""),
        sa.Column("category_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incident_categories.id", ondelete="SET NULL"), nullable=True),
        sa.Column("severity", sa.String(16), nullable=False, server_default="sev3"),
        sa.Column("priority", sa.String(16), nullable=False, server_default="p3"),
        sa.Column("impact_level", sa.String(16), nullable=False, server_default="medium"),
        sa.Column("current_impact", sa.Text(), nullable=False, server_default=""),
        sa.Column("future_impact", sa.Text(), nullable=False, server_default=""),
        sa.Column("status", sa.String(24), nullable=False, server_default="registered"),
        sa.Column("configuration_item_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("configuration_items.id", ondelete="SET NULL"), nullable=True),
        sa.Column("unaffected_ci_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("configuration_items.id", ondelete="SET NULL"), nullable=True),
        sa.Column("affected_service", sa.String(180), nullable=False, server_default=""),
        sa.Column("incident_model_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incident_models.id", ondelete="SET NULL"), nullable=True),
        sa.Column("source_system", sa.String(64), nullable=False, server_default="manual"),
        sa.Column("error_signatures", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("time_first_symptom", sa.DateTime(timezone=True), nullable=True),
        sa.Column("time_last_good_function", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reported_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("assigned_to", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("search_tsv", postgresql.TSVECTOR(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("severity IN ('sev1', 'sev2', 'sev3', 'sev4')", name="ck_incident_severity"),
        sa.CheckConstraint("priority IN ('p1', 'p2', 'p3', 'p4')", name="ck_incident_priority"),
        sa.CheckConstraint("impact_level IN ('critical', 'high', 'medium', 'low')", name="ck_incident_impact_level"),
        sa.CheckConstraint(
            "status IN ('detected', 'registered', 'classified', 'diagnosing', 'swarming', 'resolved', 'closed')",
            name="ck_incident_status",
        ),
    )
    op.create_index("ix_incidents_incident_number", "incidents", ["incident_number"], unique=True)
    op.create_index("ix_incidents_category_id", "incidents", ["category_id"])
    op.create_index("ix_incidents_configuration_item_id", "incidents", ["configuration_item_id"])
    op.create_index("ix_incidents_status_severity_created", "incidents", ["status", "severity", "created_at"])
    op.create_index("ix_incidents_search_tsv", "incidents", ["search_tsv"], postgresql_using="gin")
    op.execute(
        "CREATE INDEX ix_incidents_title_trgm ON incidents USING gin (title gin_trgm_ops)"
    )

    # 9. Incident Investigations
    op.create_table(
        "incident_investigations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("investigator_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("entry_type", sa.String(32), nullable=False, server_default="note"),
        sa.Column("investigation_notes", sa.Text(), nullable=False),
        sa.Column("diagnostic_findings", sa.Text(), nullable=False, server_default=""),
        sa.Column("action_started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("action_completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "entry_type IN ('note', 'hypothesis', 'experiment_result', 'escalation')",
            name="ck_investigation_entry_type",
        ),
    )
    op.create_index("ix_incident_investigations_incident_id", "incident_investigations", ["incident_id"])

    # 10. Incident Resolutions
    op.create_table(
        "incident_resolutions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("root_cause", sa.Text(), nullable=False),
        sa.Column("resolution_description", sa.Text(), nullable=False),
        sa.Column("resolution_steps", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("resolution_status", sa.String(24), nullable=False, server_default="applied"),
        sa.Column("workaround_applied", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("permanent_fix_status", sa.String(24), nullable=False, server_default="not_required"),
        sa.Column("knowledge_status", sa.String(24), nullable=False, server_default="draft"),
        sa.Column("verified_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("resolution_status IN ('proposed', 'applied', 'confirmed', 'reopened')", name="ck_resolution_status"),
        sa.CheckConstraint(
            "permanent_fix_status IN ('not_required', 'pending', 'in_progress', 'completed')",
            name="ck_permanent_fix_status",
        ),
        sa.CheckConstraint("knowledge_status IN ('draft', 'verified', 'retired')", name="ck_knowledge_status"),
    )
    op.create_index("ix_incident_resolutions_knowledge_status", "incident_resolutions", ["knowledge_status"])

    # 11. Incident Embeddings
    op.create_table(
        "incident_embeddings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("chunk_type", sa.String(24), nullable=False, server_default="symptom"),
        sa.Column("embedding_model", sa.String(120), nullable=False),
        sa.Column("embedding_dim", sa.Integer(), nullable=False, server_default="384"),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("sanitized_text", sa.Text(), nullable=False),
        sa.Column("embedding", pgvector.sqlalchemy.Vector(384), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("incident_id", "chunk_type", "embedding_model", name="uq_incident_embedding_model_chunk"),
        sa.CheckConstraint("chunk_type IN ('symptom', 'resolution')", name="ck_embedding_chunk_type"),
    )
    op.create_index("ix_incident_embeddings_incident_id", "incident_embeddings", ["incident_id"])
    op.create_index(
        "ix_incident_embeddings_hnsw_cosine",
        "incident_embeddings",
        ["embedding"],
        postgresql_using="hnsw",
        postgresql_with={"m": 16, "ef_construction": 64},
        postgresql_ops={"embedding": "vector_cosine_ops"},
    )

    # 12. AI Analyses
    op.create_table(
        "ai_analyses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("model_identifier", sa.String(120), nullable=False),
        sa.Column("prompt_version", sa.String(32), nullable=False, server_default="v1"),
        sa.Column("classification", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("extracted_entities", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("potential_causes", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("analysis_summary", sa.Text(), nullable=False),
        sa.Column("confidence_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("latency_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_ai_analyses_incident_id", "ai_analyses", ["incident_id"])

    # 13. AI Recommendations
    op.create_table(
        "ai_recommendations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("analysis_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("ai_analyses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("recommendation", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("supporting_evidence", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("confidence_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("evidence_status", sa.String(32), nullable=False, server_default="grounded"),
        sa.Column("recommendation_status", sa.String(32), nullable=False, server_default="pending_review"),
        sa.Column("feedback_notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("reviewed_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "evidence_status IN ('grounded', 'insufficient_evidence', 'verification_warning')",
            name="ck_ai_rec_evidence_status",
        ),
        sa.CheckConstraint(
            "recommendation_status IN ('pending_review', 'accepted', 'partially_accepted', 'rejected')",
            name="ck_ai_rec_status",
        ),
    )
    op.create_index("ix_ai_recommendations_incident_id", "ai_recommendations", ["incident_id"])

    # 14. Incident Relationships
    op.create_table(
        "incident_relationships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("source_incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("related_incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("relationship_type", sa.String(32), nullable=False),
        sa.Column("similarity_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("correlation_signals", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("verification_status", sa.String(24), nullable=False, server_default="hypothesis"),
        sa.Column("verified_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("source_incident_id <> related_incident_id", name="ck_rel_no_self"),
        sa.CheckConstraint(
            "relationship_type IN ('duplicate', 'common_cause', 'cascade', 'historical_precedent')",
            name="ck_rel_type",
        ),
        sa.CheckConstraint(
            "verification_status IN ('hypothesis', 'confirmed', 'dismissed')",
            name="ck_rel_verification_status",
        ),
        sa.UniqueConstraint("source_incident_id", "related_incident_id", "relationship_type", name="uq_inc_rel_edge"),
    )
    op.create_index("ix_incident_relationships_source_incident_id", "incident_relationships", ["source_incident_id"])
    op.create_index("ix_incident_relationships_related_incident_id", "incident_relationships", ["related_incident_id"])

    # 15. Major Incident Clusters
    op.create_table(
        "major_incident_clusters",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("cluster_code", sa.String(40), nullable=False, unique=True),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("suspected_root_ci_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("configuration_items.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.String(24), nullable=False, server_default="candidate"),
        sa.Column("confidence_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('candidate', 'confirmed_major', 'dismissed', 'closed')", name="ck_cluster_status"),
    )

    # 16. Cluster Members
    op.create_table(
        "cluster_members",
        sa.Column("cluster_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("major_incident_clusters.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # 17. Swarm Sessions
    op.create_table(
        "swarm_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lead_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.String(24), nullable=False, server_default="active"),
        sa.Column("shared_summary", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('active', 'resolved', 'closed')", name="ck_swarm_status"),
    )
    op.create_index("ix_swarm_sessions_incident_id", "swarm_sessions", ["incident_id"])

    # 18. Swarm Participants
    op.create_table(
        "swarm_participants",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("swarm_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("swarm_sessions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("specialist_role", sa.String(64), nullable=False),
        sa.Column("assigned_focus", sa.Text(), nullable=False, server_default=""),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("swarm_id", "user_id", name="uq_swarm_participant"),
    )
    op.create_index("ix_swarm_participants_swarm_id", "swarm_participants", ["swarm_id"])

    # 19. Technical Debt Items
    op.create_table(
        "technical_debt_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("incident_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("resolution_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incident_resolutions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("configuration_item_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("configuration_items.id", ondelete="SET NULL"), nullable=True),
        sa.Column("workaround_summary", sa.Text(), nullable=False),
        sa.Column("remediation_plan", sa.Text(), nullable=False, server_default=""),
        sa.Column("recurrence_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", sa.String(24), nullable=False, server_default="open"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "status IN ('open', 'in_progress', 'remediated', 'accepted_risk')",
            name="ck_tech_debt_status",
        ),
    )
    op.create_index("ix_technical_debt_items_incident_id", "technical_debt_items", ["incident_id"])

    # 20. Audit Logs
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("action", sa.String(80), nullable=False),
        sa.Column("entity_type", sa.String(64), nullable=False),
        sa.Column("entity_id", sa.String(64), nullable=False),
        sa.Column("ip_address", sa.String(64), nullable=False, server_default=""),
        sa.Column("additional_metadata", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_audit_logs_user_id", "audit_logs", ["user_id"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_timestamp", "audit_logs", ["timestamp"])
    op.create_index("ix_audit_entity_timestamp", "audit_logs", ["entity_type", "entity_id", "timestamp"])


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("technical_debt_items")
    op.drop_table("swarm_participants")
    op.drop_table("swarm_sessions")
    op.drop_table("cluster_members")
    op.drop_table("major_incident_clusters")
    op.drop_table("incident_relationships")
    op.drop_table("ai_recommendations")
    op.drop_table("ai_analyses")
    op.drop_table("incident_embeddings")
    op.drop_table("incident_resolutions")
    op.drop_table("incident_investigations")
    op.drop_table("incidents")
    op.drop_table("incident_models")
    op.drop_table("ci_relationships")
    op.drop_table("configuration_items")
    op.drop_table("incident_categories")
    op.drop_table("user_sessions")
    op.drop_table("users")
    op.drop_table("roles")
