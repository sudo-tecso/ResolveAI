# ResolveAI — Project Context

## Problem Statement
Banking IT teams suffer repeated service disruptions (DB connection pool exhaustion, SQL regressions, payment API timeouts, authentication errors) where historical fixes exist in fragmented tickets but cannot be retrieved or synthesized during live triage.

## Core Principles
1. **Not a Ticketing System:** ResolveAI focuses on symptom understanding, historical evidence retrieval, RAG-grounded recommendations, correlation/Major Incident detection, ITIL 4 swarming, and technical debt tracking.
2. **Evidence & Safety First:** AI outputs strictly separate observed symptoms, verified historical evidence, and inferred hypotheses. Never autonomously executes production changes.
3. **ITIL 4 Alignment:** Informed by the ITIL 4 Incident Management Practice Guide (`Incident-management.pdf`), capturing concurrent timelines, affected vs. comparable unaffected CIs, workarounds vs. permanent fixes, and repeatable Incident Models.
4. **Data Honesty:** Synthetic banking incident data used in development/demos is explicitly tagged (`is_synthetic = true`). Performance targets are evaluated through controlled, leakage-free benchmarks—never assumed.
