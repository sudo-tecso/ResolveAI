# ResolveAI — Phase 2 Dashboard & Analytics Metric Definitions

All operational metrics are computed server-side in FastAPI (`GET /api/v1/analytics/summary`) from persisted `public.incidents` and `public.resolutions` records.

| Metric | Exact Definition | Edge Cases & Missing Data |
|---|---|---|
| **Total Incidents** | Count of all rows in `public.incidents`. | Returns `0` when empty. |
| **Open Incidents** | Count of incidents where `status IN ('Open', 'Investigating', 'Pending')`. | Excludes `Resolved` and `Closed`. |
| **Critical Incidents** | `critical_incidents`: `severity = 'Critical'` across all records. `critical_open_incidents`: `severity = 'Critical'` and open. | Returns `0` when none match. |
| **Resolved / Closed Incidents** | Count of incidents where `status IN ('Resolved', 'Closed')`. | Counted even if `resolved_at` is missing. |
| **MTTR (Average Resolution Time)** | Mean of `(resolved_at - created_at)` in minutes for incidents where `status IN ('Resolved', 'Closed')`, `resolved_at IS NOT NULL`, and `resolved_at >= created_at`. | Records with missing or invalid (`resolved_at < created_at`) timestamps are excluded from the denominator. Returns `mttr_minutes: null` and `mttr_sample_size: 0` when no valid samples exist. |
| **Volume by Category & Status** | Exact counts grouped by `category` and by `status`. | All 5 categories/statuses initialized to `0` if absent. |
| **Recent Incidents** | Up to 5 most recent incidents ordered by `created_at DESC`. | Returns `[]` when empty. |
| **Recurring Incidents (Deterministic Rule)** | Groups of incidents sharing the same `(configuration_item_id, category)` where `count >= 2` and `configuration_item_id IS NOT NULL`. | Does not use AI; returns `[]` if no CI+category pair has ≥ 2 incidents. |
