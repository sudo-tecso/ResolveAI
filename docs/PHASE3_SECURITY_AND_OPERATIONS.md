# ResolveAI — Phase 3 Security, Evaluation, Benchmark & Operations Guide

## 1. Security & Quality Review

| Control | Implementation & Observed Evidence | Status |
|---|---|---|
| **JWT Verification** | `backend/app/core/security.py` verifies Supabase Auth HS256/RS256/ES256 JWTs (`SUPABASE_JWT_SECRET` / JWKS) on every protected endpoint; missing, invalid, or expired tokens return `401`. | Verified |
| **Role-Based Access Control (RBAC)** | Central `Permission` enum & `ROLE_PERMISSIONS` in `backend/app/core/permissions.py` enforced via FastAPI dependencies (`require_permission`). `Read Only User` is blocked (`403`) from incident creation, AI analysis/re-analysis, feedback, correlation mutations, and resolution verification. | Verified |
| **Row Level Security (RLS)** | Live Supabase `pg_tables` / `pg_policies` audit confirmed `rls_enabled = true` on all 14 `public` tables (`incidents`, `profiles`, `roles`, `configuration_items`, `investigations`, `resolutions`, `audit_logs`, `incident_embeddings`, `incident_relationships`, `ai_analyses`, `ai_recommendations`, `ai_analysis_jobs`, `ai_analysis_sources`, `ai_recommendation_feedback`). Tables with `policy_count = 0` (`ai_analysis_jobs`, `ai_analysis_sources`, `ai_recommendation_feedback`) default-deny browser clients and are accessed strictly server-side by FastAPI. | Verified |
| **Backend-Only Secrets** | `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, `SUPABASE_DB_PASSWORD`, and `DIRECT_URL` live only in `.env` (gitignored). Frontend scan confirmed zero occurrences of `11434`, `OLLAMA`, `SECRET_KEY`, or `SERVICE_ROLE` in `frontend/src/`. | Verified |
| **Ollama Network Isolation** | `OLLAMA_BASE_URL` defaults to `http://localhost:11434` and is called exclusively from FastAPI (`backend/app/services/llm_gateway.py` and `ai_engine/rag.py`). Never exposed to the browser. | Verified |
| **Masking & Safe Logs** | `ai_engine/sanitizer.py` redacts emails, Bearer tokens, and card-like numbers before embedding/LLM calls. `classify_safe_job_error()` in `ai_service.py` maps internal exceptions to safe error codes/messages without leaking URLs, credentials, or stack traces. | Verified |
| **Prompt Injection Defense** | `ai_engine/rag.py` wraps incident fields and retrieved evidence in `<UNTRUSTED_INCIDENT_DATA>` and `<UNTRUSTED_RETRIEVED_EVIDENCE>` delimiters, neutralizes closing delimiter breakouts, strips `<think>...</think>` reasoning blocks, and validates output with Pydantic `StructuredAIAnalysis`. | Verified |
| **Source Traceability** | `_filter_ungrounded_citations` strips fabricated `INC-xxxx` IDs and unverified resolutions from `verified_known_resolutions`. | Verified |
| **No Autonomous Remediation** | RAG system prompt and API surface are strictly advisory; no DB write, service restart, or infrastructure mutation tools exist for the LLM. | Verified |

---

## 2. Retrieval, RAG & Failure Recovery Evaluation

- **Retrieval Relevance & Verification Distinction**: `RetrievalService.search_similar_incidents` uses `all-MiniLM-L6-v2` (384-d) with Supabase `pgvector` cosine similarity (`match_incident_embeddings`). Similarity scores are surfaced strictly as ranking signals (`Similarity rank: 0.xx`), never as root-cause probability or confidence percentages. Unverified records are explicitly labelled `Unverified Resolution (Do Not Cite as Confirmed Solution)`.
- **No-Evidence Behavior**: When `retrieved_records` is empty, `run_rag_analysis` sets `insufficient_evidence = True`, `confidence_level = "low"`, keeps `verified_known_resolutions = []`, and states the gap in `limitations` and `information_gaps`.
- **Schema Validity & Grounding**: Verified via `backend/tests/test_rag_pipeline.py` (malformed JSON, schema mismatch, prompt-injection breakout, `<think>` stripping, fabricated `INC-9999` removal).
- **Durable Job Recovery**: `ai_analysis_jobs` tracks `queued` / `running` / `succeeded` / `failed`, `attempt_count`, `max_attempts`, `next_retry_at`, `heartbeat_at`, `last_error_code`, and `error_message`. Partial unique index `uq_ai_jobs_one_active_per_incident` prevents duplicate active jobs; `DurableAIWorker.recover_stale_jobs()` re-queues interrupted `running` jobs on restart.

---

## 3. Host & Gemma 4 e4b Hardware Benchmark

Measured on the local development host (`2026-12-18`):

| Metric | Observed Value |
|---|---|
| **OS** | Windows 11 (`Windows-11-10.0.26300-SP0`) |
| **CPU** | Intel64 Family 6 Model 154 Stepping 4, 12 logical cores (CPU-only; no NVIDIA GPU / `nvidia-smi` absent) |
| **System RAM** | 15.68 GB total (`1.01–3.13 GB` available during runs) |
| **Model Tag & Digest** | `gemma4:e4b` (`dc35e8d9c606`, `7.5B` params, `Q4_K_M`, `6.6 GB` on disk) |
| **Context Length** | `131072` (configured `num_ctx: 4096` for RAG) |
| **1-Token Smoke Test** | `42.87s` (`42,870 ms`) returning `READY` |
| **Full Structured RAG Prompt** | **Timed out** (`>120s` default and `>180s` with `think=false`) due to CPU-only execution and heavy memory paging under 1–3 GB free RAM. |

> [!WARNING]
> **Hardware Recommendation:** Running `gemma4:e4b` (6.6 GB) reliably for full structured JSON RAG responses requires either **16+ GB of free RAM** (32 GB total RAM on CPU) or a **GPU with >= 8 GB VRAM**.

---

## 4. Architecture & Data Flow

```mermaid
flowchart LR
  UI["Next.js Frontend (Browser)"] -->|"HTTPS + Supabase JWT"| API["FastAPI Backend (/api/v1)"]
  API -->|"Secret Key / Service Role"| DB["Supabase PostgreSQL + pgvector"]
  API -->|"Enqueue durable job"| JOBS["ai_analysis_jobs"]
  WORKER["DurableAIWorker (Lifespan / Standalone)"] -->|"Claim SKIP LOCKED"| JOBS
  WORKER -->|"384-d Sentence Transformers"| DB
  WORKER -->|"HTTP localhost:11434 (Backend-only)"| OLLAMA["Local Ollama (gemma4:e4b)"]
```

---

## 5. Setup, Startup & Operations

### 5.1 Environment Configuration
1. Copy `.env.example` to `.env` (and `frontend/.env.local` for `NEXT_PUBLIC_*` vars).
2. Populate `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, `DIRECT_URL`, and `OLLAMA_MODEL=gemma4:e4b`.

### 5.2 Database Migrations & Rollback
Migrations in `database/migrations/` (applied in order `0001` -> `0010`):
- `0001_initial_schema.sql` — Core tables (`roles`, `profiles`, `configuration_items`, `incidents`, `investigations`, `resolutions`, `incident_relationships`, `audit_logs`, etc.)
- `0004_phase3_ai_schema.sql` — `ai_analysis_jobs`, `incident_embeddings` (384-d HNSW), `ai_analysis_sources`, `ai_recommendation_feedback`, `match_incident_embeddings`
- `0006_import_provenance.sql`, `0007_retrieval_filters.sql`, `0008_rag_versions.sql`, `0009_durable_ai_jobs.sql`, `0010_feedback_and_correlation.sql`

**Rollback pattern:** Additive migrations (`0008`–`0010`) can be rolled back in reverse order by dropping added columns/indexes (`drop index if exists uq_ai_jobs_one_active_per_incident; alter table ... drop column if exists ...;`) after taking a `pg_dump` snapshot.

### 5.3 Starting Ollama, Backend, Worker & Frontend
```powershell
# 1. Start Ollama & verify model
ollama serve
ollama pull gemma4:e4b

# 2. Start FastAPI backend (includes supervised DurableAIWorker when AI_WORKER_ENABLED=true)
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000

# Optional standalone worker process (set AI_WORKER_ENABLED=false on API if separated)
.\.venv\Scripts\python.exe -m app.workers.ai_worker

# 3. Start Next.js frontend
cd frontend
npm run dev
```

---

## 6. Troubleshooting & Limitations

- **Ollama 404 on `/api/chat`**: Verify `.env` has `OLLAMA_MODEL=gemma4:e4b` (not `gemma:e4b`) and `ollama list` shows `gemma4:e4b`.
- **Ollama `ReadTimeout` (504 / `ollama_unavailable`)**: On CPU-only hosts with < 8 GB free RAM, `gemma4:e4b` swaps to disk and times out. Increase `OLLAMA_TIMEOUT_SECONDS` or deploy on a GPU/higher-RAM host. Jobs automatically retry up to `AI_JOB_MAX_ATTEMPTS`.
- **429 Too Many Requests on Re-analyze**: Intentional cooldown (`AI_REANALYSIS_COOLDOWN_SECONDS=60`). Wait for the `Retry-After` header duration.
- **Production Readiness Status**: **Not yet production-ready.** While all 55 automated backend tests and the 17-route Next.js production build pass, live end-to-end `gemma4:e4b` RAG generation timed out on the current CPU-only / low-free-RAM host, and Phase 6 external security/load testing on target production hardware has not yet been completed.
