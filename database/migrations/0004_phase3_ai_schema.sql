-- =============================================================================
-- ResolveAI — Stage 3.1: Additive Phase 3 AI & pgvector Schema
-- Reuses existing Phase 2 tables without duplication.
-- =============================================================================

-- 1. Durable Async Job Tracking
create table if not exists public.ai_analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  triggered_by uuid references public.profiles(id) on delete set null,
  trigger_type text not null default 'auto_on_create'
    check (trigger_type in ('auto_on_create', 'manual_retry', 'reanalysis')),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  model_name text not null default 'gemma4:12b',
  attempt_count integer not null default 0,
  error_message text not null default '',
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_jobs_incident_created
  on public.ai_analysis_jobs(incident_id, created_at desc);

-- 2. Extend incident_embeddings (reuses Phase 2 table)
alter table public.incident_embeddings
  add column if not exists content_hash text not null default '',
  add column if not exists source_type text not null default 'incident_record',
  add column if not exists is_active boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chk_embedding_source_type'
  ) then
    alter table public.incident_embeddings
      add constraint chk_embedding_source_type
      check (source_type in ('incident_record', 'verified_resolution'));
  end if;
end $$;

create unique index if not exists uq_incident_embedding_version
  on public.incident_embeddings(incident_id, model_name, embedding_version, source_type);

create index if not exists ix_incident_embeddings_hnsw_cosine
  on public.incident_embeddings using hnsw (embedding vector_cosine_ops)
  where is_active = true;

-- 3. Extend ai_analyses (reuses Phase 2 table)
alter table public.ai_analyses
  add column if not exists confidence_level text not null default 'Moderate',
  add column if not exists limitations text not null default '',
  add column if not exists job_id uuid references public.ai_analysis_jobs(id) on delete set null;

create index if not exists idx_ai_analyses_incident_created
  on public.ai_analyses(incident_id, created_at desc);

-- 4. Point-in-Time RAG Source Evidence
create table if not exists public.ai_analysis_sources (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.ai_analyses(id) on delete cascade,
  source_incident_id uuid not null references public.incidents(id) on delete cascade,
  source_resolution_id uuid references public.resolutions(id) on delete set null,
  similarity_score double precision not null,
  is_verified_snapshot boolean not null default false,
  embedding_model text not null default 'all-MiniLM-L6-v2',
  embedding_version text not null default 'v1',
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_sources_analysis
  on public.ai_analysis_sources(analysis_id, similarity_score desc);

-- 5. Recommendation Feedback
create table if not exists public.ai_recommendation_feedback (
  id uuid primary key default gen_random_uuid(),
  recommendation_id uuid not null references public.ai_recommendations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  feedback_type text not null
    check (feedback_type in ('accepted', 'useful', 'led_to_resolution', 'irrelevant', 'different_root_cause')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_feedback_rec
  on public.ai_recommendation_feedback(recommendation_id, created_at desc);

-- 6. pgvector Cosine Similarity Search RPC (verified resolutions prioritized/filtered)
create or replace function public.match_incident_embeddings(
  query_embedding vector(384),
  match_count integer default 5,
  min_similarity double precision default 0.35,
  verified_only boolean default true,
  active_model text default 'all-MiniLM-L6-v2',
  exclude_incident_id uuid default null
)
returns table (
  incident_id uuid,
  incident_number text,
  title text,
  description text,
  category text,
  affected_system text,
  resolution_id uuid,
  root_cause text,
  resolution_description text,
  is_workaround boolean,
  is_verified boolean,
  similarity_score double precision
)
language sql
stable
as $$
  select
    i.id as incident_id,
    i.incident_number,
    i.title,
    i.description,
    i.category,
    coalesce(ci.name, 'Unassigned CI') as affected_system,
    r.id as resolution_id,
    r.root_cause,
    r.resolution_description,
    coalesce(r.is_workaround, false) as is_workaround,
    coalesce(r.is_verified, false) as is_verified,
    (1 - (ie.embedding <=> query_embedding))::double precision as similarity_score
  from public.incident_embeddings ie
  join public.incidents i on i.id = ie.incident_id
  left join public.configuration_items ci on ci.id = i.configuration_item_id
  left join public.resolutions r on r.incident_id = i.id
    and (not verified_only or r.is_verified = true)
  where ie.is_active = true
    and ie.model_name = active_model
    and (exclude_incident_id is null or i.id <> exclude_incident_id)
    and (not verified_only or r.id is not null)
    and (1 - (ie.embedding <=> query_embedding)) >= min_similarity
  order by ie.embedding <=> query_embedding asc
  limit match_count;
$$;
