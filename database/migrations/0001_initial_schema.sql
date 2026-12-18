-- =============================================================================
-- ResolveAI — Phase 2 Initial Supabase PostgreSQL Schema (11 Core Tables)
-- =============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- 1. ROLES
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  role_name text not null unique,
  description text not null default '',
  created_at timestamptz not null default now()
);

-- 2. PROFILES (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role_id uuid not null references public.roles(id) on delete restrict,
  department text not null default 'IT Operations',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. CONFIGURATION ITEMS
create table if not exists public.configuration_items (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  ci_type text not null,
  environment text not null default 'PROD-EU-WEST',
  criticality text not null default 'Tier 1 - Mission Critical',
  description text not null default '',
  created_at timestamptz not null default now()
);

-- 4. INCIDENTS
create sequence if not exists public.incident_number_seq start 43;

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  incident_number text not null unique default ('INC-' || lpad(nextval('public.incident_number_seq')::text, 4, '0')),
  title text not null,
  description text not null,
  category text not null check (category in ('Application', 'Database', 'Authentication', 'Network', 'Capacity')),
  severity text not null check (severity in ('Critical', 'High', 'Medium', 'Low')),
  priority text not null check (priority in ('P1', 'P2', 'P3', 'P4')),
  status text not null default 'Open' check (status in ('Open', 'Investigating', 'Pending', 'Resolved', 'Closed')),
  configuration_item_id uuid references public.configuration_items(id) on delete set null,
  reported_by uuid references public.profiles(id) on delete set null,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  closed_at timestamptz
);

create index if not exists idx_incidents_status_severity on public.incidents(status, severity, created_at desc);
create index if not exists idx_incidents_ci on public.incidents(configuration_item_id);

-- 5. INVESTIGATIONS
create table if not exists public.investigations (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  investigator_id uuid references public.profiles(id) on delete set null,
  findings text not null,
  actions_taken text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_investigations_incident on public.investigations(incident_id, created_at desc);

-- 6. RESOLUTIONS
create table if not exists public.resolutions (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  root_cause text not null,
  resolution_description text not null,
  is_workaround boolean not null default false,
  permanent_fix_status text not null default 'Complete' check (permanent_fix_status in ('Complete', 'Pending', 'Not Required')),
  is_verified boolean not null default false,
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_resolutions_incident on public.resolutions(incident_id);
create index if not exists idx_resolutions_verified on public.resolutions(is_verified);
create unique index if not exists uq_one_verified_resolution_per_incident
  on public.resolutions(incident_id) where is_verified = true;

-- 7. AI ANALYSES (Schema ready; populated in Phase 3)
create table if not exists public.ai_analyses (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  summary text not null,
  classification jsonb not null default '{}'::jsonb,
  potential_causes jsonb not null default '[]'::jsonb,
  supporting_incident_ids uuid[] not null default '{}',
  model_name text not null,
  prompt_version text not null default 'v1',
  created_at timestamptz not null default now()
);

-- 8. AI RECOMMENDATIONS (Schema ready; populated in Phase 3)
create table if not exists public.ai_recommendations (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.ai_analyses(id) on delete cascade,
  recommendation text not null,
  supporting_evidence text not null default '',
  confidence text not null default 'Moderate',
  status text not null default 'Pending review' check (status in ('Pending review', 'Accepted', 'Completed', 'Rejected')),
  created_at timestamptz not null default now()
);

-- 9. INCIDENT EMBEDDINGS (Schema ready; populated in Phase 3)
create table if not exists public.incident_embeddings (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  embedding vector(384) not null,
  model_name text not null default 'all-MiniLM-L6-v2',
  embedding_version text not null default 'v1',
  created_at timestamptz not null default now()
);

-- 10. INCIDENT RELATIONSHIPS (Schema ready; populated in Phase 4)
create table if not exists public.incident_relationships (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  related_incident_id uuid not null references public.incidents(id) on delete cascade,
  relationship_type text not null default 'similar_symptoms',
  similarity_score double precision not null default 0.0,
  verification_status text not null default 'Pending validation' check (verification_status in ('Pending validation', 'Validated', 'Dismissed')),
  created_at timestamptz not null default now(),
  constraint chk_distinct_incidents check (incident_id <> related_incident_id)
);

create unique index if not exists uq_incident_pair
  on public.incident_relationships (least(incident_id, related_incident_id), greatest(incident_id, related_incident_id));

-- 11. AUDIT LOGS
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);
