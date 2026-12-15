# ResolveAI — Testing & Evaluation Strategy

## Test Layers
- **Milestone 1.1:** ORM metadata validation, vector dimension consistency (`Settings.embedding_dimension == 384`), constraint/FK checks, offline Alembic SQL compilation.
- **Phase 1 (Milestone 1.2):** Sanitizer unit tests, hybrid retrieval integration tests, and leakage-free offline benchmark (`Precision@1/3/5`, `Recall@3/5`, `MRR`, p50/p95 latency).
- **Phase 2+:** Auth/RBAC security tests, LLM structured parsing tests, citation verification tests, and baseline vs. post-deployment KPI evaluation.

## Leakage Prevention Rule
Holdout evaluation incidents never expose `root_cause` or `resolution_steps` to query construction or retrieval indexing, and temporal cutoffs are enforced.
