-- Phase 3 RAG versioning and structured output persistence
-- Additive migration on public.ai_analyses

alter table public.ai_analyses
    add column if not exists retrieval_version text not null default 'v1.0';

alter table public.ai_analyses
    add column if not exists structured_output jsonb not null default '{}'::jsonb;

comment on column public.ai_analyses.retrieval_version is 'Version of the semantic retrieval pipeline used when generating the analysis.';
comment on column public.ai_analyses.structured_output is 'Validated Pydantic JSON output produced by the RAG pipeline.';
