# ResolveAI — IT Incident Intelligence and Resolution Platform

ResolveAI is an AI-powered IT Incident Intelligence and Resolution Platform built with **Next.js (TypeScript + Tailwind CSS)**, **Python FastAPI**, and **Supabase** (PostgreSQL, Auth, Row Level Security, and `pgvector`).

## Project Structure

- `frontend/` — Next.js App Router UI (all 13 Phase 1 screens, Supabase Auth client, FastAPI integration)
- `backend/` — Python 3.12 + FastAPI service (`/api/v1` routes, schemas, services, repositories, RBAC & JWT verification)
- `database/` — Supabase SQL migrations (`0001_initial_schema.sql`), RLS policies (`0002_rls_policies.sql`), and synthetic seed data (`0003_seed_synthetic_data.sql`)
- `docs/` — Setup, Auth/RBAC, and architecture documentation

## Quick Start

### 1. Configure Environment Variables
- Copy `.env.example` to `.env` (for the backend) and fill in your Supabase Cloud credentials (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`).
- Copy `frontend/.env.example` to `frontend/.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` only.
- See [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) and [docs/AUTH_AND_RBAC.md](docs/AUTH_AND_RBAC.md) for details.

### 2. Start the FastAPI Backend
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 3. Test Health & OpenAPI Docs
- **Health endpoint:** Open `http://localhost:8000/api/v1/health` (or run `curl http://localhost:8000/api/v1/health`).
- **Interactive OpenAPI Docs (Swagger UI):** Open `http://localhost:8000/docs` in your browser.
- **ReDoc:** Open `http://localhost:8000/redoc`.

### 4. Start the Frontend
```powershell
cd frontend
npm run dev
```
Open `http://localhost:3000`.

## Running Backend Tests
```powershell
backend\.venv\Scripts\pytest.exe backend\tests\ -v
```
