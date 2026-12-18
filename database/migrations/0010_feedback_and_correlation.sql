-- =============================================================================
-- ResolveAI — Stage 3.6: Human-Supervised Feedback & Incident Correlation
-- Expands evaluation feedback types and adds rationale/actor/audit timestamps
-- to incident_relationships while preserving self-link and A-B/B-A guards.
-- =============================================================================

-- 1. Recommendation evaluation feedback (never automatic truth)
do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
  from pg_constraint
  where conrelid = 'public.ai_recommendation_feedback'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%feedback_type%';

  if v_constraint is not null then
    execute format('alter table public.ai_recommendation_feedback drop constraint %I', v_constraint);
  end if;
end $$;

alter table public.ai_recommendation_feedback
  add constraint chk_ai_feedback_type
  check (
    feedback_type in (
      'useful',
      'not_useful',
      'incorrect',
      'incomplete',
      'accepted',
      'led_to_resolution',
      'irrelevant',
      'different_root_cause'
    )
  );

alter table public.ai_recommendation_feedback
  add column if not exists is_evaluation_only boolean not null default true;

comment on column public.ai_recommendation_feedback.is_evaluation_only is
  'Feedback is strictly for AI evaluation; never treated as verified root cause or automatic truth.';

-- 2. Incident correlation relationships: suggested / confirmed / rejected
update public.incident_relationships
set verification_status = 'suggested'
where verification_status = 'Pending validation';

update public.incident_relationships
set verification_status = 'confirmed'
where verification_status = 'Validated';

update public.incident_relationships
set verification_status = 'rejected'
where verification_status = 'Dismissed';

do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
  from pg_constraint
  where conrelid = 'public.incident_relationships'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%verification_status%';

  if v_constraint is not null then
    execute format('alter table public.incident_relationships drop constraint %I', v_constraint);
  end if;
end $$;

alter table public.incident_relationships
  add constraint chk_incident_rel_verification_status
  check (verification_status in ('suggested', 'confirmed', 'rejected'));

alter table public.incident_relationships
  alter column verification_status set default 'suggested';

alter table public.incident_relationships
  add column if not exists rationale text not null default '',
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- Existing constraints preserved from 0001_initial_schema.sql:
--   chk_distinct_incidents check (incident_id <> related_incident_id)
--   uq_incident_pair on (least(incident_id, related_incident_id), greatest(incident_id, related_incident_id))
