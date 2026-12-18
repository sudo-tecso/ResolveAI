"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Lock,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge, SeverityBadge, StatusBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  api,
  ApiAIAnalysisBundle,
  ApiError,
  ApiIncident,
  ApiInvestigation,
  ApiResolution,
  ApiUserProfile,
} from "@/services/api";
import { IncidentStatus } from "@/types/resolveai";

function IncidentDetailsContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const isHistoricalMode = searchParams.get("mode") === "historical";

  const {
    currentUser,
    incidents: demoIncidents,
    notes: demoNotes,
    resolutions: demoResolutions,
    users: demoUsers,
    updateIncidentStatus,
    updateIncidentAssignee,
  } = useDemo();

  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [liveInc, setLiveInc] = useState<ApiIncident | null>(null);
  const [liveNotes, setLiveNotes] = useState<ApiInvestigation[]>([]);
  const [liveResolutions, setLiveResolutions] = useState<ApiResolution[]>([]);
  const [liveUsers, setLiveUsers] = useState<ApiUserProfile[]>([]);
  const [aiBundle, setAiBundle] = useState<ApiAIAnalysisBundle | null>(null);
  const [aiActionMsg, setAiActionMsg] = useState<string | null>(null);
  const [isReanalyzing, setIsReanalyzing] = useState(false);

  const canModify = currentUser.roleTitle !== "Read Only User";

  const loadLiveDetails = useCallback(async () => {
    if (!isSupabaseConfigured || !params.id) return;
    setLoading(true);
    setError(null);
    try {
      const [inc, invs, ress, usrs, ai] = await Promise.all([
        api.getIncident(params.id),
        api.listInvestigations(params.id),
        api.listResolutions(params.id),
        api.listUsers(),
        api.getAIAnalysis(params.id).catch(() => null),
      ]);
      setLiveInc(inc);
      setLiveNotes(invs);
      setLiveResolutions(ress);
      setLiveUsers(usrs);
      setAiBundle(ai);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void loadLiveDetails();
  }, [loadLiveDetails]);

  useEffect(() => {
    if (!isSupabaseConfigured || !params.id) return;
    const st = aiBundle?.latest_job?.status;
    if (st !== "queued" && st !== "running" && st !== "processing") return;
    const timer = setInterval(() => {
      void api.getAIAnalysis(params.id).then(setAiBundle).catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [aiBundle?.latest_job?.status, params.id]);

  if (isSupabaseConfigured && loading) {
    return (
      <AppShell breadcrumbs={[{ label: "All Incidents", href: "/incidents" }, { label: "Loading..." }]}>
        <LoadingState label="Loading incident details..." />
      </AppShell>
    );
  }

  if (isSupabaseConfigured && error) {
    return (
      <AppShell breadcrumbs={[{ label: "All Incidents", href: "/incidents" }, { label: "Error" }]}>
        <ErrorState error={error} onRetry={loadLiveDetails} />
      </AppShell>
    );
  }

  const demoInc = !isSupabaseConfigured ? demoIncidents.find((i) => i.id === params.id) : null;
  const incident = isSupabaseConfigured ? liveInc : demoInc;

  if (!incident) {
    return (
      <AppShell breadcrumbs={[{ label: "All Incidents", href: "/incidents" }, { label: "Not Found" }]}>
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-3">
          <h1 className="font-headline text-headline-lg text-on-surface">Incident not found</h1>
          <Link href="/incidents" className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-lg">
            Back to All Incidents
          </Link>
        </div>
      </AppShell>
    );
  }

  const incNumber = "incidentNumber" in incident ? incident.incidentNumber : incident.incident_number;
  const readOnly = isHistoricalMode || ("isHistoricalOnly" in incident && Boolean(incident.isHistoricalOnly));
  const ciName =
    "affectedSystemName" in incident
      ? incident.affectedSystemName
      : incident.configuration_items?.name ?? "Unassigned CI";
  const envName =
    "environment" in incident
      ? incident.environment
      : incident.configuration_items?.environment ?? "PROD";
  const reportedAt =
    "reportedAtUtc" in incident
      ? incident.reportedAtUtc
      : new Date(incident.created_at).toLocaleString("en-GB", { timeZone: "UTC" });
  const badgeStatus = incident.status === "Closed" ? "Resolved" : incident.status;

  const resolution = isSupabaseConfigured
    ? liveResolutions.find((r) => r.is_verified) ?? liveResolutions[0]
    : demoResolutions.find((r) => r.incidentId === incident.id);

  const handleStatusChange = async (nextStatus: string) => {
    setMutationError(null);
    if (!isSupabaseConfigured) {
      updateIncidentStatus(incident.id, nextStatus as IncidentStatus);
      return;
    }
    try {
      await api.updateIncident(incident.id, { status: nextStatus });
      await loadLiveDetails();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const handleAssigneeChange = async (nextAssignee: string) => {
    setMutationError(null);
    if (!isSupabaseConfigured) {
      updateIncidentAssignee(incident.id, nextAssignee);
      return;
    }
    try {
      await api.updateIncident(incident.id, { assigned_to: nextAssignee || null });
      await loadLiveDetails();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Failed to update assignee.");
    }
  };

  const handleControlledReanalysis = async () => {
    if (!isSupabaseConfigured || !canModify || isReanalyzing) return;
    setIsReanalyzing(true);
    setAiActionMsg(null);
    try {
      const job = await api.reanalyzeIncident(incident.id);
      if (job.deduplicated) {
        setAiActionMsg("An active AI analysis job is already queued or running.");
      } else {
        setAiActionMsg("AI re-analysis queued asynchronously.");
      }
      const updated = await api.getAIAnalysis(incident.id);
      setAiBundle(updated);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setAiActionMsg(err.message);
      } else {
        setAiActionMsg(err instanceof Error ? err.message : "Failed to queue AI re-analysis.");
      }
    } finally {
      setIsReanalyzing(false);
    }
  };

  return (
    <AppShell
      breadcrumbs={[{ label: "All Incidents", href: "/incidents" }, { label: incNumber }]}
      topBarRight={
        <Link
          href={`/ai-analysis?incidentId=${incident.id}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary-container"
        >
          <BrainCircuit className="w-4 h-4" />
          <span>AI Analysis (Phase 3)</span>
        </Link>
      }
    >
      {readOnly && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface-variant">
          <Lock className="w-4 h-4 text-secondary shrink-0" />
          <p className="font-body text-body-sm">
            <strong>Historical Reference Mode (Read-Only):</strong> Viewing archived incident{" "}
            <span className="font-mono">{incNumber}</span>.
          </p>
        </div>
      )}

      {mutationError && (
        <div role="alert" className="p-3 rounded bg-error-container text-on-error-container font-body text-body-sm">
          {mutationError}
        </div>
      )}

      <section className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Link href="/incidents" className="inline-flex items-center gap-1 font-label text-label-md text-secondary hover:underline mr-1">
              <ArrowLeft className="w-4 h-4" />
              Queue
            </Link>
            <span className="font-mono text-mono-md px-2 py-0.5 rounded-sm bg-surface-container text-on-surface">
              {incNumber}
            </span>
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={badgeStatus} />
            <DemoBadge label={isSupabaseConfigured ? "Live record" : "Demo record"} />
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">{incident.title}</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Reported {reportedAt} UTC • {ciName}
          </p>
        </div>

        {!readOnly && (
          <Link
            href={`/workspace?incidentId=${incident.id}`}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg shadow-xs"
          >
            <FlaskConical className="w-[18px] h-[18px]" />
            <span>Open Workspace</span>
          </Link>
        )}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 flex flex-col gap-6">
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
            <h2 className="font-title text-title-lg text-on-surface">Problem Description</h2>
            <p className="font-body text-body-md text-on-surface-variant leading-relaxed">
              {incident.description}
            </p>
          </article>

          {resolution && (
            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-title text-title-lg text-on-surface">Root Cause &amp; Resolution</h2>
                {"is_verified" in resolution ? (
                  resolution.is_verified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified Fix
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
                      Unverified
                    </span>
                  )
                ) : resolution.isVerified ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified Fix
                  </span>
                ) : null}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-body-sm">
                <div className="p-3 rounded bg-surface-container-low/60 border border-outline-variant/60">
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">Root cause</span>
                  <p className="text-on-surface">
                    {"rootCause" in resolution ? resolution.rootCause : resolution.root_cause}
                  </p>
                </div>
                <div className="p-3 rounded bg-surface-container-low/60 border border-outline-variant/60">
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">Resolution summary</span>
                  <p className="text-on-surface">
                    {"resolutionDescription" in resolution
                      ? resolution.resolutionDescription
                      : resolution.resolution_description}
                  </p>
                </div>
              </div>
            </article>
          )}

          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">Investigation Notes</h2>
              {!readOnly && (
                <Link href={`/workspace?incidentId=${incident.id}`} className="font-label text-label-md text-secondary hover:underline">
                  Add note in Workspace
                </Link>
              )}
            </div>
            {(isSupabaseConfigured ? liveNotes : demoNotes.filter((n) => n.incidentId === incident.id)).length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">No investigation notes recorded yet.</p>
            ) : (
              <div className="divide-y divide-outline-variant/60">
                {(isSupabaseConfigured
                  ? liveNotes
                  : demoNotes.filter((n) => n.incidentId === incident.id)
                ).map((note) => (
                  <div key={note.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-on-surface">
                        {"authorName" in note ? note.authorName : note.profiles?.full_name ?? "Investigator"}
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {"timestampUtc" in note
                          ? note.timestampUtc
                          : new Date(note.created_at).toLocaleString("en-GB", { timeZone: "UTC" })}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">{note.findings}</p>
                  </div>
                ))}
              </div>
            )}
          </article>
        </div>

        <aside className="xl:col-span-4 flex flex-col gap-6">
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-title-lg text-on-surface">AI Intelligence Status</h2>
              <DemoBadge label="ADVISORY" tone="warning" />
            </div>

            {isSupabaseConfigured ? (
              <>
                <dl className="divide-y divide-outline-variant/60 text-body-sm">
                  <div className="py-2 flex justify-between gap-2 items-center">
                    <dt className="text-on-surface-variant">Job status</dt>
                    <dd className="font-mono text-mono-sm">
                      {aiBundle?.latest_job ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm ${
                            aiBundle.latest_job.status === "succeeded" || aiBundle.latest_job.status === "completed"
                              ? "bg-success-container text-on-success-container"
                              : aiBundle.latest_job.status === "failed"
                              ? "bg-error-container text-on-error-container"
                              : "bg-secondary-container text-on-secondary-container"
                          }`}
                        >
                          {(aiBundle.latest_job.status === "queued" ||
                            aiBundle.latest_job.status === "running" ||
                            aiBundle.latest_job.status === "processing") && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          {aiBundle.latest_job.status}
                        </span>
                      ) : (
                        "not queued"
                      )}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <dt className="text-on-surface-variant">Last run</dt>
                    <dd className="font-mono text-mono-sm text-on-surface tabular-nums">
                      {aiBundle?.latest_job?.completed_at || aiBundle?.analysis?.created_at
                        ? new Date(
                            aiBundle.latest_job?.completed_at ?? aiBundle.analysis!.created_at
                          ).toLocaleString("en-GB", { timeZone: "UTC" })
                        : "Pending"}
                    </dd>
                  </div>
                  {aiBundle?.latest_job?.attempt_count !== undefined && (
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-on-surface-variant">Attempts</dt>
                      <dd className="font-mono text-mono-sm text-on-surface tabular-nums">
                        {aiBundle.latest_job.attempt_count} / {aiBundle.latest_job.max_attempts ?? 3}
                      </dd>
                    </div>
                  )}
                  {aiBundle?.analysis && (
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-on-surface-variant">Model / Versions</dt>
                      <dd className="font-mono text-mono-sm text-on-surface">
                        {aiBundle.analysis.model_name} ({aiBundle.analysis.prompt_version})
                      </dd>
                    </div>
                  )}
                </dl>

                {aiBundle?.latest_job?.status === "failed" && aiBundle.latest_job.error_message && (
                  <div className="p-2.5 rounded bg-error-container/70 text-on-error-container text-body-sm flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{aiBundle.latest_job.error_message}</span>
                  </div>
                )}

                {aiActionMsg && (
                  <p className="font-body text-body-sm text-on-surface-variant bg-surface-container-low p-2.5 rounded border border-outline-variant/60">
                    {aiActionMsg}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/ai-analysis?incidentId=${incident.id}`}
                    className="flex-1 text-center px-3 py-2 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary-container"
                  >
                    View AI Analysis
                  </Link>
                  {canModify && !readOnly && (
                    <button
                      type="button"
                      disabled={
                        isReanalyzing ||
                        aiBundle?.latest_job?.status === "queued" ||
                        aiBundle?.latest_job?.status === "running"
                      }
                      onClick={handleControlledReanalysis}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isReanalyzing ? "animate-spin" : ""}`} />
                      <span>Re-analyze</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="font-body text-body-sm text-on-surface-variant">
                Demo mode active.{" "}
                <Link href={`/ai-analysis?incidentId=${incident.id}`} className="text-secondary hover:underline">
                  Open Demo AI Analysis
                </Link>
              </p>
            )}
          </article>

          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">Incident Record</h2>
            {!readOnly && (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface-variant">Lifecycle status</span>
                  <select
                    value={incident.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                  >
                    <option value="Open">Open</option>
                    <option value="Investigating">Investigating</option>
                    <option value="Pending">Pending</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface-variant">Assigned specialist</span>
                  <select
                    value={("assignedTo" in incident ? incident.assignedTo : incident.assigned_to) ?? ""}
                    onChange={(e) => handleAssigneeChange(e.target.value)}
                    className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                  >
                    <option value="">Unassigned</option>
                    {isSupabaseConfigured
                      ? liveUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.full_name} ({u.roles?.role_name ?? u.department})
                          </option>
                        ))
                      : demoUsers.map((u) => (
                          <option key={u.id} value={u.shortName}>
                            {u.shortName} ({u.roleTitle})
                          </option>
                        ))}
                  </select>
                </label>
              </div>
            )}

            <dl className="divide-y divide-outline-variant/60 text-body-sm">
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-on-surface-variant">Category</dt>
                <dd className="font-medium text-on-surface">{incident.category}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-on-surface-variant">Priority</dt>
                <dd className="font-mono text-mono-md text-on-surface">{incident.priority}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-on-surface-variant">Affected CI</dt>
                <dd className="font-medium text-on-surface">{ciName}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-on-surface-variant">Environment</dt>
                <dd className="font-mono text-mono-md text-on-surface">{envName}</dd>
              </div>
            </dl>
          </article>
        </aside>
      </div>
    </AppShell>
  );
}

export default function IncidentDetailsPage() {
  return (
    <Suspense fallback={<div className="p-8 font-body text-body-md text-on-surface-variant">Loading incident details...</div>}>
      <IncidentDetailsContent />
    </Suspense>
  );
}
