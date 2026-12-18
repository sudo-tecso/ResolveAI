# ResolveAI — Supabase Configuration Guide (Local Development)

This guide explains how to configure Supabase Cloud credentials locally **without** exposing secret keys in browser code, logs, or Git.

## 1. Where to Enter Values Locally

- **Backend (`backend/.env` or root `.env`):**
  Copy `.env.example` to `.env` in the repository root (or `backend/.env`). Both `.env` and `backend/.env` are ignored by Git.
- **Frontend (`frontend/.env.local`):**
  Copy `frontend/.env.example` to `frontend/.env.local`. `frontend/.env.local` is ignored by Git.

> **Security Rule:** Never put `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, or `SUPABASE_DB_PASSWORD` in `frontend/.env.local` or any `NEXT_PUBLIC_*` variable.

## 2. Environment Variables Explained (Current Supabase Terminology)

| Variable | Where Used | Supabase Dashboard Location | Purpose |
|---|---|---|---|
| `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` | Backend & Frontend | Project Settings → Data API | Your Supabase project's HTTPS API endpoint (`https://<ref>.supabase.co`). Safe for client use. |
| `SUPABASE_PUBLISHABLE_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Frontend (and optional Backend) | Project Settings → API Keys → **Publishable key** (legacy: `anon`) | Public client key (`sb_publishable_...`) used by the browser to sign in via Supabase Auth. Protected by Row Level Security (RLS). |
| `SUPABASE_SECRET_KEY` | **Backend Only** | Project Settings → API Keys → **Secret key** (legacy: `service_role`) | Privileged server key (`sb_secret_...`) used by FastAPI for admin user provisioning and server-side DB operations. Never expose to the browser. |
| `SUPABASE_JWT_SECRET` | **Backend Only** | Project Settings → JWT Keys / Legacy JWT Secret | Used by FastAPI to cryptographically verify Supabase Auth access tokens sent by the frontend. |
| `SUPABASE_DB_PASSWORD` | **Backend / Admin Only** | Project Settings → Database | Direct PostgreSQL password (only needed for direct SQL/migration tools, never in frontend). |
| `NEXT_PUBLIC_API_BASE_URL` | Frontend | Local config (`http://localhost:8000/api/v1`) | URL of the FastAPI backend API. |

## 3. Applying Database Schema & Seed Data

1. Open your Supabase Cloud project → **SQL Editor**.
2. Run the scripts in order:
   - `database/migrations/0001_initial_schema.sql`
   - `database/policies/0002_rls_policies.sql`
   - `database/seed_data/0003_seed_synthetic_data.sql`
3. Bootstrap your first **Administrator**:
   - Create the first user in **Authentication → Users**.
   - Insert a matching row in `public.profiles` linking that user's UUID to the `Administrator` role in `public.roles`.
   - All subsequent users are provisioned from the ResolveAI **Administration** screen.
