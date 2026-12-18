# ResolveAI — Safe Historical Incident Import Guide (CSV / Excel)

## 1. Safety & Governance Rules
- **Approved Anonymised Data Only:** Never import real bank incident tickets, customer PII, credentials, or production logs without formal approval and anonymisation.
- **Pre-AI Sanitization & Field Masking:** All imported text passes through `sanitize_text()` (redacting emails, card numbers, IBANs, and secrets). Additional columns can be explicitly masked via `mask_fields`.
- **`status = Resolved` Does NOT Mean Verified:** Only records with explicit verification (`is_verified = true`) are classified as `verified_resolved` and eligible for trusted RAG retrieval.
- **Preview Before Commit:** Always run `POST /api/v1/ai/import-preview` first to inspect validation errors, duplicates, and classifications before calling `POST /api/v1/ai/import-commit`.

## 2. Record Classifications
1. `verified_resolved` — `Resolved`/`Closed` with `resolution_description` AND explicit `is_verified = true`.
2. `unverified_resolved` — `Resolved`/`Closed` with `resolution_description` where `is_verified` is false.
3. `open_in_progress` — `Open`, `Investigating`, or `Pending` (cannot be marked verified).
4. `duplicate_merged` — `source_record_id` already exists in `source_system` or earlier in the same file.
5. `incomplete` — Missing `title`, `description` (< 10 chars), or `Resolved` without `resolution_description` (excluded from commit).

## 3. Provenance Fields
Apply [0006_import_provenance.sql](file:///c:/Users/User/Downloads/EPI-RESOLVE/database/migrations/0006_import_provenance.sql) to store `source_system`, `source_record_id`, `import_batch_id`, `import_classification`, and `is_synthetic` on `public.incidents`.

## 4. API Workflow (`IT Manager` / `Administrator` Only)
- `POST /api/v1/ai/import-preview` (`multipart/form-data`: `file` `.csv`/`.xlsx`, `source_system`, `field_mapping` JSON, `mask_fields` JSON)
- `POST /api/v1/ai/import-commit` (same form fields; inserts valid non-duplicate rows, records provenance & audit log, and indexes embeddings).
