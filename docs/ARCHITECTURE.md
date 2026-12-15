# ResolveAI — Architecture Documentation

## Architectural Pattern
ResolveAI is implemented as a **Modular Monolith** with strict internal domain boundaries:
- `app/api/` — HTTP routers, request validation, RBAC dependencies
- `app/services/` — ITIL 4 incident lifecycle and business orchestration
- `app/repositories/` — Async SQLAlchemy + pgvector/FTS queries
- `app/ai/` — Sanitization, embeddings, hybrid retrieval, LLM gateway, RAG, LangGraph workflows, correlation
- `app/security/` — Argon2id hashing, session-tracked JWT auth, RBAC, audit logging

## Key Design Decisions (Approved)
1. **Single Source of Truth:** Active and historical incidents live in `incidents` + `incident_resolutions` (`knowledge_status = 'verified'`), avoiding duplicated knowledge tables.
2. **Symptom-Side Vector Indexing:** `incident_embeddings` separates `symptom` chunks from `resolution` chunks to eliminate symptom-to-resolution semantic asymmetry.
3. **Hybrid Retrieval:** Dense cosine search (`all-MiniLM-L6-v2`, 384-d HNSW) is fused via Reciprocal Rank Fusion (RRF) with PostgreSQL `tsvector` + `pg_trgm` so exact banking error codes (`ORA-00020`, `SQLSTATE 53300`) and CI IDs match reliably.
4. **Next.js App Router:** Frontend uses `src/app/` + `src/features/` + `src/components/` with TypeScript and Tailwind CSS.
