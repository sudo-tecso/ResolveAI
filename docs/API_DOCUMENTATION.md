# ResolveAI — API Documentation

Base Prefix: `/api/v1`

## Implemented (Milestone 1.1)
- `GET /api/v1/health` — Returns application status, PostgreSQL + `pgvector` connectivity status, and active embedding model name.

## Planned Endpoints
- **Auth:** `/api/v1/auth/{login,logout,me}`
- **Incidents:** `/api/v1/incidents/...` (intake, list, detail, investigations, resolve, verify-resolution)
- **AI & RAG:** `/api/v1/ai/{analyze,analysis,recommendations}/...`
- **Knowledge:** `/api/v1/knowledge/{ingest,search,incidents,models}`
- **Correlation:** `/api/v1/correlation/{related,major-incidents}`
- **Swarming, Analytics, Admin:** `/api/v1/{swarming,analytics,admin}/...`
