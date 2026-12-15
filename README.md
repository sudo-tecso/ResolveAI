# ResolveAI — Intelligent IT Incident Resolution Engine

ResolveAI is an enterprise AI-powered IT Incident Resolution and Intelligence Engine tailored for Banking and Financial Services IT Operations. It operates as an intelligent analytical layer alongside ITSM and monitoring platforms to transform verified historical resolutions into evidence-backed diagnostic and remediation guidance.

## Architecture Overview

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS
- **Backend:** Python 3.12 + FastAPI + Pydantic v2 + SQLAlchemy 2.0 (Modular Monolith)
- **Database & Vector Store:** PostgreSQL 16 + `pgvector` (HNSW cosine) + `pg_trgm` + full-text `tsvector`
- **Embeddings:** Sentence Transformers (`all-MiniLM-L6-v2`, 384 dimensions)
- **AI Orchestration & LLM:** LangGraph deterministic workflow + provider-agnostic LLM gateway (Ollama locally; gated enterprise hosted adapter)

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` and update secrets.
2. Start PostgreSQL + pgvector, backend, and frontend:
   ```bash
   docker compose up -d postgres
   ```
3. Apply database migrations:
   ```bash
   cd backend
   alembic upgrade head
   ```

## Documentation Index

- [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)
- [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)
- [docs/SECURITY.md](docs/SECURITY.md)
- [docs/TESTING.md](docs/TESTING.md)
