-- =============================================================================
-- ResolveAI — Stage 3.6: pgvector Semantic Retrieval with Metadata Filters
-- =============================================================================

create or replace function public.match_incident_embeddings(
  query_embedding vector(384),
  match_count integer default 5,
  min_similarity double precision default 0.35,
  verified_only boolean default true,
  active_model text default 'all-MiniLM-L6-v2',
  exclude_incident_id uuid default null,
  category_filter text default null,
  ci_filter uuid default null
)
returns table (
  incident_id uuid,
  incident_number text,
  title text,
  description text,
  category text,
  configuration_item_id uuid,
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
    i.configuration_item_id,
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
    and (category_filter is null or i.category = category_filter)
    and (ci_filter is null or i.configuration_item_id = ci_filter)
    and (not verified_only or r.id is not null)
    and (1 - (ie.embedding <=> query_embedding)) >= min_similarity
  order by ie.embedding <=> query_embedding asc
  limit match_count;
$$;
