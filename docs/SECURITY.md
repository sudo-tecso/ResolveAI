# ResolveAI — Security & Governance Specification

## Controls Implemented / Planned
1. **Authentication:** Argon2id password hashing + JWT in `HttpOnly`, `SameSite=Lax` cookies backed by `user_sessions` for immediate server-side revocation on logout.
2. **RBAC:** Enforced on every API endpoint (`admin`, `incident_manager`, `specialist`, `service_desk`, `auditor`).
3. **Pre-AI Sanitization Boundary:** Regex and pattern redaction removes PANs/IBANs, credentials, tokens, emails, and PII prior to both vector embedding and LLM inference.
4. **Data Egress Policy:** `ALLOW_EXTERNAL_LLM=false` by default; local Ollama is used unless an external provider is explicitly authorized.
5. **Prompt-Injection Defense & Read-Only AI:** Untrusted text is isolated inside explicit delimiters; LangGraph has zero DB write/DDL/restart/exec tools.
6. **Auditability:** All state-changing operations write to append-only `audit_logs`.
