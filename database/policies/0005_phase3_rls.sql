-- =============================================================================
-- ResolveAI — Stage 3.1: Phase 3 RLS Policies
-- =============================================================================

alter table public.ai_analysis_jobs enable row level security;
alter table public.ai_analysis_sources enable row level security;
alter table public.ai_recommendation_feedback enable row level security;

-- Authenticated read access
create policy "Authenticated users can read ai_analysis_jobs"
  on public.ai_analysis_jobs for select to authenticated using (true);

create policy "Authenticated users can read ai_analysis_sources"
  on public.ai_analysis_sources for select to authenticated using (true);

create policy "Authenticated users can read ai_recommendation_feedback"
  on public.ai_recommendation_feedback for select to authenticated using (true);

-- Operational staff (excluding Read Only User) can update recommendation status and submit feedback
create policy "Operational staff can update ai_recommendations status"
  on public.ai_recommendations for update to authenticated
  using (public.current_user_role() in ('Administrator', 'IT Manager', 'IT Support Engineer', 'Specialist', 'Database Administrator', 'Network Engineer'));

create policy "Operational staff can submit recommendation feedback"
  on public.ai_recommendation_feedback for insert to authenticated
  with check (public.current_user_role() in ('Administrator', 'IT Manager', 'IT Support Engineer', 'Specialist', 'Database Administrator', 'Network Engineer'));
