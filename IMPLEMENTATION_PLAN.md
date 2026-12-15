# ResolveAI — Phased Implementation Plan

## Milestone A (Target: December 18, 2026) — Core Phase 1 & Phase 2 Prototype
- **Milestone 1.1 (Current):** Repository init, Docker Compose (`pgvector/pgvector:pg16`), FastAPI core, 20-table PostgreSQL + pgvector schema, Alembic migrations, project docs, schema/migration tests.
- **Milestone 1.2 (Phase 1):** Synthetic banking incident dataset + CMDB CI graph (`data/synthetic/`), PII/secret sanitization pipeline, `all-MiniLM-L6-v2` embedding engine, hybrid retrieval (`pgvector` HNSW + FTS/`pg_trgm` + RRF), knowledge search API, retrieval evaluation harness (`Precision@K`, `Recall@K`, `MRR`, latency).
- **Milestone 2.1 (Phase 2):** Argon2id + HttpOnly JWT auth + RBAC + audit logs, Incident intake APIs, provider-agnostic Ollama LLM adapter, structured Phase 2 incident analyzer, and Next.js core operational UI (Dashboard, Incident Submission, Historical Search, AI Analysis).

## Milestone B (Post-Submission Incremental Expansion)
- **Phase 3:** LangGraph deterministic workflow, grounded RAG recommendations with citation verification & abstention gate, human feedback loop.
- **Phase 4:** Multi-signal incident correlation (semantic + temporal + CI topology + error codes) and Major Incident clustering.
- **Phase 5:** ITIL 4 Swarming workspace, verified knowledge promotion, Technical Debt tracker.
- **Phase 6:** MTTR, FTR, recommendation acceptance, and baseline comparison analytics.
- **Phase 7:** Security hardening, performance benchmarking, backup/recovery & operational runbooks.
