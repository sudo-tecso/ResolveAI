-- =============================================================================
-- ResolveAI — Stage 3.5: Durable AI Analysis Job Queue & Worker Recovery
-- Tracks queued/running/succeeded/failed, attempts, timestamps, safe errors,
-- idempotency (max 1 active job per incident), and atomic SKIP LOCKED claiming.
-- =============================================================================

-- Normalize any legacy Phase 3 job statuses before updating check constraint
update public.ai_analysis_jobs
set status = 'running'
where status = 'processing';

update public.ai_analysis_jobs
set status = 'succeeded'
where status = 'completed';

-- Drop existing status check constraint if present
do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
  from pg_constraint
  where conrelid = 'public.ai_analysis_jobs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%status%';

  if v_constraint is not null then
    execute format('alter table public.ai_analysis_jobs drop constraint %I', v_constraint);
  end if;
end $$;

alter table public.ai_analysis_jobs
  add constraint chk_ai_jobs_status
  check (status in ('queued', 'running', 'succeeded', 'failed'));

alter table public.ai_analysis_jobs
  add column if not exists max_attempts integer not null default 3,
  add column if not exists next_retry_at timestamptz,
  add column if not exists last_error_code text not null default '',
  add column if not exists heartbeat_at timestamptz,
  add column if not exists worker_id text not null default '',
  add column if not exists idempotency_key text not null default '',
  add column if not exists updated_at timestamptz not null default now();

-- Enforce at most ONE active (queued or running) analysis job per incident
create unique index if not exists uq_ai_jobs_one_active_per_incident
  on public.ai_analysis_jobs (incident_id)
  where status in ('queued', 'running');

create index if not exists idx_ai_jobs_queue_poll
  on public.ai_analysis_jobs (status, next_retry_at, created_at)
  where status = 'queued';

create index if not exists idx_ai_jobs_running_heartbeat
  on public.ai_analysis_jobs (heartbeat_at)
  where status = 'running';

-- Atomic job claim & stale-worker recovery using FOR UPDATE SKIP LOCKED
create or replace function public.claim_next_ai_analysis_job(
  p_worker_id text,
  p_stale_after_seconds integer default 180
)
returns setof public.ai_analysis_jobs
language plpgsql
security definer
as $$
declare
  v_job public.ai_analysis_jobs%rowtype;
begin
  -- 1. Recover stale 'running' jobs left behind by crashed/restarted workers
  update public.ai_analysis_jobs
  set
    status = case when attempt_count < max_attempts then 'queued' else 'failed' end,
    next_retry_at = case when attempt_count < max_attempts then now() else null end,
    completed_at = case when attempt_count < max_attempts then null else now() end,
    last_error_code = 'worker_interrupted',
    error_message = case
      when attempt_count < max_attempts then 'Previous worker stopped before completion; job re-queued.'
      else 'Analysis failed after worker interruption and max retry attempts.'
    end,
    worker_id = '',
    updated_at = now()
  where status = 'running'
    and coalesce(heartbeat_at, started_at, created_at) < now() - make_interval(secs => greatest(p_stale_after_seconds, 10));

  -- 2. Atomically claim the oldest eligible queued job
  select *
  into v_job
  from public.ai_analysis_jobs
  where status = 'queued'
    and (next_retry_at is null or next_retry_at <= now())
  order by created_at asc
  for update skip locked
  limit 1;

  if not found then
    return;
  end if;

  update public.ai_analysis_jobs
  set
    status = 'running',
    attempt_count = attempt_count + 1,
    started_at = coalesce(started_at, now()),
    heartbeat_at = now(),
    worker_id = p_worker_id,
    updated_at = now()
  where id = v_job.id
  returning * into v_job;

  return next v_job;
end;
$$;
