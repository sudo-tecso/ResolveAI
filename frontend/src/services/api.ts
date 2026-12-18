import { getSupabaseClient } from "@/lib/supabase";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1"
).replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = "api_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface ApiUserProfile {
  id: string;
  full_name: string;
  email: string;
  role_id: string;
  role_name?: string;
  roles?: { role_name?: string } | null;
  department: string;
  is_active: boolean;
  created_at?: string;
}

export interface ApiRole {
  id: string;
  role_name: string;
  description: string;
}

export interface ApiConfigurationItem {
  id: string;
  name: string;
  ci_type: string;
  environment: string;
  criticality: string;
  description: string;
}

export interface ApiIncident {
  id: string;
  incident_number: string;
  title: string;
  description: string;
  category: "Application" | "Database" | "Authentication" | "Network" | "Capacity";
  severity: "Critical" | "High" | "Medium" | "Low";
  priority: "P1" | "P2" | "P3" | "P4";
  status: "Open" | "Investigating" | "Pending" | "Resolved" | "Closed";
  configuration_item_id: string | null;
  configuration_items?: { name?: string; environment?: string; ci_type?: string } | null;
  reported_by: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
  closed_at?: string | null;
}

export interface PaginatedIncidentsResponse {
  items: ApiIncident[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ApiInvestigation {
  id: string;
  incident_id: string;
  investigator_id: string | null;
  profiles?: { full_name?: string; department?: string } | null;
  findings: string;
  actions_taken: string;
  created_at: string;
}

export interface ApiResolution {
  id: string;
  incident_id: string;
  root_cause: string;
  resolution_description: string;
  is_workaround: boolean;
  permanent_fix_status: "Complete" | "Pending" | "Not Required";
  is_verified: boolean;
  verified_by: string | null;
  verified_at?: string | null;
  created_at: string;
  incidents?: {
    id: string;
    incident_number: string;
    title: string;
    category: string;
    configuration_items?: { name?: string } | null;
  } | null;
}

export interface ApiRecurringGroup {
  configuration_item_id: string;
  configuration_item_name: string;
  category: string;
  incident_count: number;
}

export interface ApiAnalyticsSummary {
  total_incidents: number;
  open_incidents: number;
  critical_incidents: number;
  critical_open_incidents: number;
  resolved_incidents: number;
  verified_resolutions: number;
  mttr_minutes: number | null;
  mttr_sample_size: number;
  by_category: Record<string, number>;
  by_status: Record<string, number>;
  recurring_groups: ApiRecurringGroup[];
  recent_incidents: ApiIncident[];
}

export interface ApiAIJob {
  id: string;
  incident_id: string;
  status: "queued" | "running" | "succeeded" | "failed" | "processing" | "completed";
  trigger_type?: string;
  model_name: string;
  attempt_count?: number;
  max_attempts?: number;
  last_error_code?: string;
  error_message?: string;
  deduplicated?: boolean;
  started_at?: string | null;
  next_retry_at?: string | null;
  created_at: string;
  completed_at?: string | null;
}

export interface ApiStructuredAIOutput {
  incident_summary: string;
  observed_symptoms: string[];
  potential_causes: Array<{
    title: string;
    rationale: string;
    source_ids: string[];
    likelihood: "high" | "medium" | "low";
    hypothesis_status: "supported_by_history" | "ai_hypothesis";
  }>;
  recommended_checks: Array<{
    recommendation: string;
    supporting_evidence: string;
    source_ids: string[];
    confidence: "high" | "medium" | "low";
  }>;
  historical_matches: Array<{
    incident_number: string;
    title: string;
    similarity_score: number;
    verification_state: "verified" | "unverified";
    relevance_note: string;
  }>;
  verified_known_resolutions: Array<{
    incident_number: string;
    root_cause: string;
    resolution_description: string;
    is_workaround: boolean;
  }>;
  information_gaps: string[];
  risk_warnings: string[];
  limitations: string;
  domain?: string;
  failure_mode?: string;
  suggested_priority?: string;
  confidence_level: "high" | "medium" | "low";
  insufficient_evidence: boolean;
}

export interface ApiAIAnalysisBundle {
  incident_id: string;
  incident_number: string;
  latest_job: ApiAIJob | null;
  analysis: {
    id: string;
    summary: string;
    classification: {
      domain?: string;
      failure_mode?: string;
      suggested_priority?: string;
      insufficient_evidence?: boolean;
    };
    potential_causes: Array<{
      title: string;
      rationale?: string;
      relevance?: string;
      evidence?: string;
      source_ids?: string[];
      likelihood?: string;
      hypothesis_status?: string;
    }>;
    structured_output?: ApiStructuredAIOutput | null;
    model_name: string;
    prompt_version: string;
    retrieval_version?: string;
    confidence_level: string;
    limitations: string;
    created_at: string;
  } | null;
  recommendations: Array<{
    id: string;
    recommendation: string;
    supporting_evidence: string;
    confidence: string;
    status: "Pending review" | "Accepted" | "Completed" | "Rejected";
  }>;
  sources: Array<{
    id: string;
    source_incident_id: string;
    similarity_score: number;
    is_verified_snapshot: boolean;
    incidents?: { incident_number?: string; title?: string; category?: string } | null;
    resolutions?: { root_cause?: string; resolution_description?: string; is_verified?: boolean } | null;
  }>;
}

export interface ApiSimilarIncident {
  incident_id: string;
  incident_number: string;
  title: string;
  category: string;
  affected_system: string;
  safe_excerpt?: string;
  root_cause: string | null;
  resolution_description: string | null;
  is_workaround: boolean;
  is_verified: boolean;
  verification_label?: string;
  citable_as_confirmed_solution?: boolean;
  ranking_note?: string;
  similarity_score: number;
}

export type FeedbackRating = "useful" | "not_useful" | "incorrect" | "incomplete";

export interface ApiRecommendationFeedback {
  id: string;
  recommendation_id: string;
  user_id: string | null;
  feedback_type: FeedbackRating;
  notes: string;
  is_evaluation_only?: boolean;
  evaluation_notice?: string;
  created_at: string;
  profiles?: { full_name?: string; email?: string } | null;
}

export interface ApiIncidentRelationship {
  id: string;
  incident_id: string;
  related_incident_id: string;
  relationship_type: string;
  similarity_score: number;
  verification_status: "suggested" | "confirmed" | "rejected";
  rationale: string;
  created_by?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at?: string;
  incident?: {
    id: string;
    incident_number?: string;
    title?: string;
    category?: string;
    affected_system?: string;
  } | null;
  related_incident?: {
    id: string;
    incident_number?: string;
    title?: string;
    category?: string;
    affected_system?: string;
  } | null;
}

export interface ApiAuditLog {
  id: string;
  user_id: string | null;
  profiles?: { full_name?: string; email?: string } | null;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

async function getAccessToken(): Promise<string | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg =
      body?.error?.message || body?.detail || `API request failed (${res.status})`;
    const code = body?.error?.code || `http_${res.status}`;
    throw new ApiError(res.status, msg, code);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () => request<{ status: string; database: string }>("/health"),
  getMe: () => request<ApiUserProfile>("/auth/me"),
  listRoles: () => request<ApiRole[]>("/roles"),
  listUsers: () => request<ApiUserProfile[]>("/users"),
  provisionUser: (payload: {
    full_name: string;
    email: string;
    temporary_password: string;
    role_id: string;
    department: string;
  }) =>
    request<ApiUserProfile>("/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateUser: (
    userId: string,
    payload: { full_name?: string; role_id?: string; department?: string; is_active?: boolean }
  ) =>
    request<ApiUserProfile>(`/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listConfigurationItems: () => request<ApiConfigurationItem[]>("/configuration-items"),
  listIncidents: (params?: {
    status?: string;
    severity?: string;
    category?: string;
    q?: string;
    sort_by?: string;
    sort_dir?: "asc" | "desc";
    page?: number;
    page_size?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    if (params?.severity && params.severity !== "all") qs.set("severity", params.severity);
    if (params?.category && params.category !== "all") qs.set("category", params.category);
    if (params?.q) qs.set("q", params.q);
    if (params?.sort_by) qs.set("sort_by", params.sort_by);
    if (params?.sort_dir) qs.set("sort_dir", params.sort_dir);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.page_size) qs.set("page_size", String(params.page_size));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<PaginatedIncidentsResponse>(`/incidents${suffix}`);
  },
  createIncident: (payload: {
    title: string;
    description: string;
    category: string;
    severity: string;
    configuration_item_id?: string | null;
  }) =>
    request<ApiIncident>("/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getIncident: (id: string) => request<ApiIncident>(`/incidents/${encodeURIComponent(id)}`),
  updateIncident: (
    id: string,
    payload: {
      title?: string;
      description?: string;
      category?: string;
      status?: string;
      assigned_to?: string | null;
      configuration_item_id?: string | null;
      severity?: string;
      priority?: string;
    }
  ) =>
    request<ApiIncident>(`/incidents/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listInvestigations: (incidentId: string) =>
    request<ApiInvestigation[]>(`/incidents/${encodeURIComponent(incidentId)}/investigations`),
  addInvestigation: (
    incidentId: string,
    payload: { findings: string; actions_taken?: string }
  ) =>
    request<ApiInvestigation>(`/incidents/${encodeURIComponent(incidentId)}/investigations`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listResolutions: (incidentId: string) =>
    request<ApiResolution[]>(`/incidents/${encodeURIComponent(incidentId)}/resolutions`),
  recordResolution: (
    incidentId: string,
    payload: {
      root_cause: string;
      resolution_description: string;
      is_workaround: boolean;
      is_verified: boolean;
    }
  ) =>
    request<ApiResolution>(`/incidents/${encodeURIComponent(incidentId)}/resolutions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  verifyResolution: (resolutionId: string) =>
    request<ApiResolution>(`/resolutions/${encodeURIComponent(resolutionId)}/verify`, {
      method: "POST",
    }),
  searchKnowledgeBase: (q?: string, verifiedOnly = false) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (verifiedOnly) qs.set("verified_only", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<ApiResolution[]>(`/knowledge-base${suffix}`);
  },
  getAnalyticsSummary: () => request<ApiAnalyticsSummary>("/analytics/summary"),
  listAuditLogs: (limit = 50) => request<ApiAuditLog[]>(`/audit-logs?limit=${limit}`),
  triggerAIAnalysis: (incidentId: string) =>
    request<ApiAIJob>(`/ai/analyze/${encodeURIComponent(incidentId)}`, { method: "POST" }),
  reanalyzeIncident: (incidentId: string) =>
    request<ApiAIJob>(`/ai/reanalyze/${encodeURIComponent(incidentId)}`, { method: "POST" }),
  getAIJobStatus: (jobId: string) =>
    request<ApiAIJob>(`/ai/jobs/${encodeURIComponent(jobId)}`),
  listIncidentAIJobs: (incidentId: string) =>
    request<ApiAIJob[]>(`/ai/incidents/${encodeURIComponent(incidentId)}/jobs`),
  getAIAnalysis: (incidentId: string) =>
    request<ApiAIAnalysisBundle>(`/ai/analysis/${encodeURIComponent(incidentId)}`),
  getSimilarIncidents: (incidentId: string, verifiedOnly = false) =>
    request<ApiSimilarIncident[]>(
      `/ai/similar/${encodeURIComponent(incidentId)}?verified_only=${verifiedOnly}`
    ),
  updateAIRecommendation: (
    recId: string,
    payload: { status: "Pending review" | "Accepted" | "Completed" | "Rejected"; notes?: string }
  ) =>
    request<Record<string, unknown>>(`/ai/recommendations/${encodeURIComponent(recId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  submitRecommendationFeedback: (
    recId: string,
    payload: { feedback_type: FeedbackRating; comment?: string }
  ) =>
    request<ApiRecommendationFeedback>(
      `/ai/recommendations/${encodeURIComponent(recId)}/feedback`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  listRecommendationFeedback: (recId: string) =>
    request<ApiRecommendationFeedback[]>(
      `/ai/recommendations/${encodeURIComponent(recId)}/feedback`
    ),
  listCorrelations: (params?: { incident_id?: string; verification_status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.incident_id) qs.set("incident_id", params.incident_id);
    if (params?.verification_status) qs.set("verification_status", params.verification_status);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<ApiIncidentRelationship[]>(`/ai/correlations${suffix}`);
  },
  createCorrelation: (payload: {
    incident_id: string;
    related_incident_id: string;
    relationship_type?: string;
    similarity_score?: number;
    rationale: string;
  }) =>
    request<ApiIncidentRelationship>("/ai/correlations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  suggestCorrelations: (incidentId: string) =>
    request<ApiIncidentRelationship[]>(
      `/ai/correlations/suggest/${encodeURIComponent(incidentId)}`,
      { method: "POST" }
    ),
  reviewCorrelation: (
    relId: string,
    payload: { verification_status: "suggested" | "confirmed" | "rejected"; rationale?: string }
  ) =>
    request<ApiIncidentRelationship>(`/ai/correlations/${encodeURIComponent(relId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
