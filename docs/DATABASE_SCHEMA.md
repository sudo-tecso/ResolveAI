# ResolveAI — PostgreSQL & pgvector Database Schema

Migration baseline: `backend/migrations/versions/0001_initial_schema.py`

## Extensions Required
- `vector` (pgvector) — 384-dimensional cosine HNSW similarity search
- `pg_trgm` — Trigram GIN similarity for error codes and CI/title fragments
- `pgcrypto` — Cryptographic utilities

## Entity Groups (20 Tables)
- **Identity & Governance:** `roles`, `users`, `user_sessions`, `audit_logs`
- **CMDB & ITIL Taxonomy:** `incident_categories`, `configuration_items`, `ci_relationships`, `incident_models`
- **Incident Lifecycle & Knowledge:** `incidents`, `incident_investigations`, `incident_resolutions`, `incident_embeddings`
- **AI Intelligence & Correlation:** `ai_analyses`, `ai_recommendations`, `incident_relationships`, `major_incident_clusters`, `cluster_members`
- **Swarming & Continual Improvement:** `swarm_sessions`, `swarm_participants`, `technical_debt_items`
