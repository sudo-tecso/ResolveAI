"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { api } from "@/services/api";
import {
  DEMO_CONFIGURATION_ITEMS,
  DEMO_ROLES,
  DEMO_USERS,
  INITIAL_ANALYSES,
  INITIAL_AUDIT_LOGS,
  INITIAL_CLUSTERS,
  INITIAL_INCIDENTS,
  INITIAL_INVESTIGATION_NOTES,
  INITIAL_NOTIFICATIONS,
  INITIAL_RECOMMENDATIONS,
  INITIAL_RESOLUTIONS,
} from "@/data/demoData";
import {
  AIAnalysisRecord,
  AIRecommendationItem,
  AuditLogEntry,
  ConfigurationItem,
  CorrelationCluster,
  DemoNotification,
  Incident,
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  InvestigationNote,
  RecommendationStatus,
  ResolutionRecord,
  RoleDefinition,
  UserProfile,
  VerificationStatus,
} from "@/types/resolveai";

interface NewIncidentInput {
  title: string;
  description: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  affectedSystemName: string;
  detectedAt: string;
  reporter: string;
}

interface ResolutionInput {
  incidentId: string;
  rootCause: string;
  resolutionDescription: string;
  isWorkaround: boolean;
  isVerified: boolean;
}

interface DemoState {
  isAuthenticated: boolean;
  currentUser: UserProfile;
  incidents: Incident[];
  notes: InvestigationNote[];
  resolutions: ResolutionRecord[];
  analyses: AIAnalysisRecord[];
  recommendations: AIRecommendationItem[];
  clusters: CorrelationCluster[];
  auditLogs: AuditLogEntry[];
  notifications: DemoNotification[];
}

interface DemoContextValue extends DemoState {
  authLoading: boolean;
  roles: RoleDefinition[];
  users: UserProfile[];
  configurationItems: ConfigurationItem[];
  signInDemo: (email: string) => void;
  signOutDemo: () => void;
  createIncident: (input: NewIncidentInput) => Incident;
  updateIncidentStatus: (incidentId: string, status: IncidentStatus) => void;
  updateIncidentAssignee: (incidentId: string, assigneeShortName: string) => void;
  runDemoAIAnalysis: (incidentId: string) => AIAnalysisRecord;
  updateRecommendationStatus: (recId: string, status: RecommendationStatus) => void;
  addInvestigationNote: (incidentId: string, findings: string, actionsTaken?: string) => void;
  recordResolution: (input: ResolutionInput) => void;
  updateClusterStatus: (clusterId: string, status: VerificationStatus) => void;
  resetDemoData: () => void;
}

const STORAGE_KEY = "resolveai_phase1_demo_state_v1";

function buildInitialState(): DemoState {
  return {
    isAuthenticated: true,
    currentUser: DEMO_USERS[0],
    incidents: INITIAL_INCIDENTS,
    notes: INITIAL_INVESTIGATION_NOTES,
    resolutions: INITIAL_RESOLUTIONS,
    analyses: INITIAL_ANALYSES,
    recommendations: INITIAL_RECOMMENDATIONS,
    clusters: INITIAL_CLUSTERS,
    auditLogs: INITIAL_AUDIT_LOGS,
    notifications: INITIAL_NOTIFICATIONS,
  };
}

function nowUtcLabel(): string {
  const now = new Date();
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mm = String(now.getUTCMinutes()).padStart(2, "0");
  return `16 Dec 2026, ${hh}:${mm} UTC`;
}

function shortUtcTime(): string {
  const now = new Date();
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mm = String(now.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm} UTC`;
}

function severityToPriority(severity: IncidentSeverity): Incident["priority"] {
  switch (severity) {
    case "Critical":
      return "P1";
    case "High":
      return "P2";
    case "Medium":
      return "P3";
    case "Low":
      return "P4";
  }
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DemoState>(buildInitialState);
  const [hydrated, setHydrated] = useState(false);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoState;
        if (parsed && Array.isArray(parsed.incidents)) {
          setState(parsed);
        }
      }
    } catch {
      // Fallback safely to default synthetic dataset
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!isSupabaseConfigured || !sb) {
      setAuthLoading(false);
      return;
    }

    const syncSession = async () => {
      const { data } = await sb.auth.getSession();
      const session = data.session;
      if (!session) {
        setState((prev) => ({ ...prev, isAuthenticated: false }));
        setAuthLoading(false);
        return;
      }
      try {
        const me = await api.getMe();
        const fullName = String(me.full_name ?? session.user.email ?? "User");
        const initials = fullName
          .split(" ")
          .map((p) => p[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
        setState((prev) => ({
          ...prev,
          isAuthenticated: true,
          currentUser: {
            ...prev.currentUser,
            id: String(me.id ?? session.user.id),
            fullName,
            shortName: fullName,
            initials: initials || "U",
            email: String(me.email ?? session.user.email ?? ""),
            roleId: String(me.role_id ?? ""),
            roleTitle: String(me.role_name ?? "Read Only User"),
            department: String(me.department ?? "IT Operations"),
            isActive: Boolean(me.is_active ?? true),
          },
        }));
      } catch {
        const fallbackName = String(
          session.user.user_metadata?.full_name ?? session.user.email ?? "User"
        );
        const fallbackInitials = fallbackName
          .split(/[\s@]+/)
          .filter(Boolean)
          .map((p) => p[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
        setState((prev) => ({
          ...prev,
          isAuthenticated: true,
          currentUser: {
            ...prev.currentUser,
            id: session.user.id,
            fullName: fallbackName,
            shortName: fallbackName,
            initials: fallbackInitials || "U",
            email: session.user.email ?? "",
          },
        }));
      } finally {
        setAuthLoading(false);
      }
    };

    void syncSession();

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setState((prev) => ({ ...prev, isAuthenticated: false }));
      } else {
        void syncSession();
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in demo mode
    }
  }, [state, hydrated]);

  const appendAudit = (
    prev: DemoState,
    action: string,
    entityType: string,
    entityId: string,
    actor?: string
  ): AuditLogEntry[] => [
    {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actor: actor ?? prev.currentUser.shortName,
      action,
      entityType,
      entityId,
      timestampUtc: nowUtcLabel(),
    },
    ...prev.auditLogs,
  ];

  const signInDemo = (email: string) => {
    const matched =
      DEMO_USERS.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) ??
      DEMO_USERS[0];
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      currentUser: matched,
      auditLogs: appendAudit(prev, "Signed into Phase 1 Demo Session", "Auth", matched.email, matched.shortName),
    }));
  };

  const signOutDemo = () => {
    const sb = getSupabaseClient();
    if (isSupabaseConfigured && sb) {
      void sb.auth.signOut();
    }
    setState((prev) => ({
      ...prev,
      isAuthenticated: false,
      auditLogs: appendAudit(prev, "Signed out of Session", "Auth", prev.currentUser.email),
    }));
  };

  const createIncident = (input: NewIncidentInput): Incident => {
    const maxNum = state.incidents.reduce((max, item) => {
      const n = Number.parseInt(item.incidentNumber.replace("INC-", ""), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 42);
    const nextNum = String(maxNum + 1).padStart(4, "0");
    const newId = `INC-${nextNum}`;
    const ci =
      DEMO_CONFIGURATION_ITEMS.find((c) => c.name === input.affectedSystemName) ??
      DEMO_CONFIGURATION_ITEMS[0];

    const newIncident: Incident = {
      id: newId,
      incidentNumber: newId,
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category,
      severity: input.severity,
      priority: severityToPriority(input.severity),
      status: "Open",
      configurationItemId: ci.id,
      affectedSystemName: ci.name,
      environment: ci.environment,
      reportedBy: input.reporter,
      assignedTo: "Unassigned",
      reportedAtUtc: input.detectedAt ? input.detectedAt.replace("T", " ") : nowUtcLabel(),
      updatedAtUtc: nowUtcLabel(),
      aiStatus: "Pending Analysis",
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestampUtc: shortUtcTime(),
          title: `Incident reported by ${input.reporter}`,
          detail: `Logged via Phase 1 demo intake for ${ci.name}.`,
          actor: input.reporter,
        },
      ],
      similarMatches: [
        {
          incidentId: "INC-0018",
          similarityScore: 86,
          matchingSymptoms: `Similar ${input.category.toLowerCase()} symptom signature on ${ci.name}.`,
        },
        {
          incidentId: "INC-0035",
          similarityScore: 74,
          matchingSymptoms: "Comparable enterprise service latency and retry pattern.",
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      incidents: [newIncident, ...prev.incidents],
      auditLogs: appendAudit(prev, "Created demo incident", "Incident", newId),
    }));

    return newIncident;
  };

  const updateIncidentStatus = (incidentId: string, status: IncidentStatus) => {
    setState((prev) => ({
      ...prev,
      incidents: prev.incidents.map((inc) =>
        inc.id === incidentId
          ? {
              ...inc,
              status,
              updatedAtUtc: nowUtcLabel(),
              resolvedAtUtc: status === "Resolved" ? nowUtcLabel() : inc.resolvedAtUtc,
              timeline: [
                {
                  id: `tl-${Date.now()}`,
                  timestampUtc: shortUtcTime(),
                  title: `Status updated to ${status}`,
                  detail: `Lifecycle status changed in Phase 1 demo session.`,
                  actor: prev.currentUser.shortName,
                },
                ...inc.timeline,
              ],
            }
          : inc
      ),
      auditLogs: appendAudit(prev, `Updated status to ${status}`, "Incident", incidentId),
    }));
  };

  const updateIncidentAssignee = (incidentId: string, assigneeShortName: string) => {
    setState((prev) => ({
      ...prev,
      incidents: prev.incidents.map((inc) =>
        inc.id === incidentId
          ? {
              ...inc,
              assignedTo: assigneeShortName,
              updatedAtUtc: nowUtcLabel(),
              timeline: [
                {
                  id: `tl-${Date.now()}`,
                  timestampUtc: shortUtcTime(),
                  title: `Assigned to ${assigneeShortName}`,
                  detail: "Specialist assignment updated in demo session.",
                  actor: prev.currentUser.shortName,
                },
                ...inc.timeline,
              ],
            }
          : inc
      ),
      auditLogs: appendAudit(prev, `Assigned incident to ${assigneeShortName}`, "Incident", incidentId),
    }));
  };

  const runDemoAIAnalysis = (incidentId: string): AIAnalysisRecord => {
    const existing = state.analyses.find((a) => a.incidentId === incidentId);
    if (existing) return existing;

    const inc = state.incidents.find((i) => i.id === incidentId);
    const created: AIAnalysisRecord = {
      id: `ana-${Date.now()}`,
      incidentId,
      summary: inc
        ? `Demo AI synthesis for "${inc.title}" on ${inc.affectedSystemName}: observed symptoms align with historical ${inc.category.toLowerCase()} saturation and dependency bottlenecks.`
        : "Demo AI synthesis generated from sample incident context.",
      domain: inc ? `${inc.category} Operations` : "IT Operations",
      failureMode: "Service Degradation / Resource Contention",
      suggestedPriority: inc ? `${inc.priority} — ${inc.severity}` : "P2 — High",
      potentialCauses: [
        {
          id: `hyp-${Date.now()}-1`,
          title: "1. Downstream Dependency Saturation or Connection Pool Limit",
          relevance: "High Relevance",
          evidence: "Matched historical case INC-0018 (Demo similarity: 86%).",
        },
        {
          id: `hyp-${Date.now()}-2`,
          title: "2. Configuration or Cache Drift Post-Change",
          relevance: "Moderate Relevance",
          evidence: "Comparable symptom timeline observed in INC-0035.",
        },
      ],
      supportingIncidentIds: ["INC-0018", "INC-0035"],
      modelName: "Demo-Llama3.1-8B-Local",
      generatedAtUtc: nowUtcLabel(),
      limitationsNote:
        "Generated in Phase 1 Demo Mode using synthetic records. Confirm all findings in live telemetry before taking action.",
    };

    const generatedRecs: AIRecommendationItem[] = [
      {
        id: `rec-${Date.now()}-1`,
        incidentId,
        priorityOrder: 1,
        title: `Inspect active connections and saturation metrics on ${inc?.affectedSystemName ?? "target CI"}`,
        whySuggested: "Primary symptom overlap with verified historical case INC-0018.",
        expectedFinding: "Elevated thread wait queues or exhausted worker pool limits.",
        risksAndCautions: "Read-only diagnostics only; capture state prior to any service restart.",
        confidence: "High",
        status: "Pending review",
        supportingIncidentId: "INC-0018",
      },
      {
        id: `rec-${Date.now()}-2`,
        incidentId,
        priorityOrder: 2,
        title: "Verify recent deployments, key rotations, or dependency health checks",
        whySuggested: "Historical case INC-0035 shows similar degradation after scheduled configuration updates.",
        expectedFinding: "Recent config delta or stale cache state correlated with start time.",
        risksAndCautions: "Confirm change freeze window before reverting configuration.",
        confidence: "Moderate",
        status: "Pending review",
        supportingIncidentId: "INC-0035",
      },
    ];

    setState((prev) => ({
      ...prev,
      analyses: [created, ...prev.analyses],
      recommendations: [...generatedRecs, ...prev.recommendations],
      incidents: prev.incidents.map((item) =>
        item.id === incidentId
          ? {
              ...item,
              aiStatus: "Demo Analysis Ready",
              timeline: [
                {
                  id: `tl-${Date.now()}`,
                  timestampUtc: shortUtcTime(),
                  title: "Demo AI Analysis completed",
                  detail: "Generated structured summary, hypotheses, and 2 advisory steps.",
                  actor: "ResolveAI Engine (Demo)",
                },
                ...item.timeline,
              ],
            }
          : item
      ),
      auditLogs: appendAudit(prev, "Triggered Demo AI Analysis", "Incident", incidentId),
    }));

    return created;
  };

  const updateRecommendationStatus = (recId: string, status: RecommendationStatus) => {
    setState((prev) => {
      const target = prev.recommendations.find((r) => r.id === recId);
      return {
        ...prev,
        recommendations: prev.recommendations.map((r) =>
          r.id === recId ? { ...r, status } : r
        ),
        auditLogs: appendAudit(
          prev,
          `Marked recommendation as ${status}`,
          "AIRecommendation",
          target?.incidentId ?? recId
        ),
      };
    });
  };

  const addInvestigationNote = (incidentId: string, findings: string, actionsTaken = "") => {
    const trimmed = findings.trim();
    if (!trimmed) return;
    setState((prev) => {
      const note: InvestigationNote = {
        id: `note-${Date.now()}`,
        incidentId,
        authorName: prev.currentUser.shortName,
        authorRole: prev.currentUser.roleTitle,
        timestampUtc: shortUtcTime(),
        findings: trimmed,
        actionsTaken: actionsTaken.trim() || "Recorded in Investigation Workspace (Demo).",
      };
      return {
        ...prev,
        notes: [note, ...prev.notes],
        incidents: prev.incidents.map((inc) =>
          inc.id === incidentId
            ? {
                ...inc,
                updatedAtUtc: nowUtcLabel(),
                timeline: [
                  {
                    id: `tl-${Date.now()}`,
                    timestampUtc: shortUtcTime(),
                    title: `${prev.currentUser.shortName} logged investigation finding`,
                    detail: trimmed,
                    actor: prev.currentUser.shortName,
                  },
                  ...inc.timeline,
                ],
              }
            : inc
        ),
        auditLogs: appendAudit(prev, "Added investigation finding", "Investigation", incidentId),
      };
    });
  };

  const recordResolution = (input: ResolutionInput) => {
    setState((prev) => {
      const newRes: ResolutionRecord = {
        id: `res-${Date.now()}`,
        incidentId: input.incidentId,
        rootCause: input.rootCause.trim(),
        resolutionDescription: input.resolutionDescription.trim(),
        isWorkaround: input.isWorkaround,
        permanentFixStatus: input.isWorkaround ? "Pending" : "Complete",
        isVerified: input.isVerified,
        verifiedBy: input.isVerified ? prev.currentUser.shortName : undefined,
        verifiedAtUtc: input.isVerified ? nowUtcLabel() : undefined,
        createdAtUtc: nowUtcLabel(),
      };
      const remaining = prev.resolutions.filter((r) => r.incidentId !== input.incidentId);
      return {
        ...prev,
        resolutions: [newRes, ...remaining],
        incidents: prev.incidents.map((inc) =>
          inc.id === input.incidentId
            ? {
                ...inc,
                status: "Resolved",
                resolvedAtUtc: nowUtcLabel(),
                updatedAtUtc: nowUtcLabel(),
                timeline: [
                  {
                    id: `tl-${Date.now()}`,
                    timestampUtc: shortUtcTime(),
                    title: input.isVerified
                      ? `Verified resolution recorded by ${prev.currentUser.shortName}`
                      : `Resolution recorded by ${prev.currentUser.shortName}`,
                    detail: input.rootCause.trim(),
                    actor: prev.currentUser.shortName,
                  },
                  ...inc.timeline,
                ],
              }
            : inc
        ),
        auditLogs: appendAudit(
          prev,
          input.isVerified ? "Recorded verified resolution" : "Recorded unverified resolution",
          "Resolution",
          input.incidentId
        ),
      };
    });
  };

  const updateClusterStatus = (clusterId: string, status: VerificationStatus) => {
    setState((prev) => ({
      ...prev,
      clusters: prev.clusters.map((c) =>
        c.id === clusterId ? { ...c, verificationStatus: status } : c
      ),
      auditLogs: appendAudit(prev, `Marked correlation ${status}`, "CorrelationCluster", clusterId),
    }));
  };

  const resetDemoData = () => {
    const fresh = buildInitialState();
    setState(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore
    }
  };

  const value = useMemo<DemoContextValue>(
    () => ({
      ...state,
      authLoading,
      roles: DEMO_ROLES,
      users: DEMO_USERS,
      configurationItems: DEMO_CONFIGURATION_ITEMS,
      signInDemo,
      signOutDemo,
      createIncident,
      updateIncidentStatus,
      updateIncidentAssignee,
      runDemoAIAnalysis,
      updateRecommendationStatus,
      addInvestigationNote,
      recordResolution,
      updateClusterStatus,
      resetDemoData,
    }),
    [state, authLoading]
  );

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoContextValue {
  const ctx = useContext(DemoContext);
  if (!ctx) {
    throw new Error("useDemo must be used within DemoProvider");
  }
  return ctx;
}
