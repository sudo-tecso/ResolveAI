-- =============================================================================
-- ResolveAI — Row Level Security (RLS) Policies
-- =============================================================================

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
as $$
  select r.role_name
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = auth.uid() and p.is_active = true
  limit 1;
$$;

-- Enable RLS on all 11 tables
alter table public.roles enable row level security;
alter table public.profiles enable row level security;
alter table public.configuration_items enable row level security;
alter table public.incidents enable row level security;
alter table public.investigations enable row level security;
alter table public.resolutions enable row level security;
alter table public.ai_analyses enable row level security;
alter table public.ai_recommendations enable row level security;
alter table public.incident_embeddings enable row level security;
alter table public.incident_relationships enable row level security;
alter table public.audit_logs enable row level security;

-- Authenticated read access for operational tables
create policy "Authenticated users can read roles" on public.roles for select to authenticated using (true);
create policy "Authenticated users can read profiles" on public.profiles for select to authenticated using (true);
create policy "Authenticated users can read CIs" on public.configuration_items for select to authenticated using (true);
create policy "Authenticated users can read incidents" on public.incidents for select to authenticated using (true);
create policy "Authenticated users can read investigations" on public.investigations for select to authenticated using (true);
create policy "Authenticated users can read resolutions" on public.resolutions for select to authenticated using (true);
create policy "Authenticated users can read ai_analyses" on public.ai_analyses for select to authenticated using (true);
create policy "Authenticated users can read ai_recommendations" on public.ai_recommendations for select to authenticated using (true);
create policy "Authenticated users can read embeddings" on public.incident_embeddings for select to authenticated using (true);
create policy "Authenticated users can read relationships" on public.incident_relationships for select to authenticated using (true);

-- Operational write policies (excludes Read Only User; DELETE denied by default via RLS)
create policy "Operational staff can create incidents" on public.incidents
  for insert to authenticated
  with check (public.current_user_role() in ('Administrator', 'IT Manager', 'IT Support Engineer', 'Specialist', 'Database Administrator', 'Network Engineer'));

create policy "Operational staff can update incidents" on public.incidents
  for update to authenticated
  using (public.current_user_role() in ('Administrator', 'IT Manager', 'IT Support Engineer', 'Specialist', 'Database Administrator', 'Network Engineer'));

create policy "Operational staff can add investigations" on public.investigations
  for insert to authenticated
  with check (public.current_user_role() in ('Administrator', 'IT Manager', 'IT Support Engineer', 'Specialist', 'Database Administrator', 'Network Engineer'));

create policy "Operational staff can record unverified resolutions" on public.resolutions
  for insert to authenticated
  with check (
    public.current_user_role() in ('Administrator', 'IT Manager', 'IT Support Engineer', 'Specialist', 'Database Administrator', 'Network Engineer')
    and (is_verified = false or public.current_user_role() in ('Administrator', 'IT Manager'))
  );

-- Verification restricted strictly to IT Manager and Administrator
create policy "Managers and Admins can verify resolutions" on public.resolutions
  for update to authenticated
  using (public.current_user_role() in ('Administrator', 'IT Manager'));

-- Admin-only user/role management & audit log visibility
create policy "Admins manage profiles" on public.profiles
  for all to authenticated
  using (public.current_user_role() = 'Administrator')
  with check (public.current_user_role() = 'Administrator');

create policy "Admins and Managers read audit logs" on public.audit_logs
  for select to authenticated
  using (public.current_user_role() in ('Administrator', 'IT Manager'));
