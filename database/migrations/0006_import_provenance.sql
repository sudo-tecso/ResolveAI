-- =============================================================================
-- ResolveAI — Stage 3.5: Historical Import Provenance & Classification
-- =============================================================================

alter table public.incidents
  add column if not exists source_system text,
  add column if not exists source_record_id text,
  add column if not exists import_batch_id uuid,
  add column if not exists import_classification text,
  add column if not exists is_synthetic boolean not null default true;

create unique index if not exists uq_incidents_source_provenance
  on public.incidents(source_system, source_record_id)
  where source_system is not null and source_record_id is not null;
