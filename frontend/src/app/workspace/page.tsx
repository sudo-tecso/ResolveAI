"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiIncident, ApiInvestigation, ApiResolution } from "@/services/api";

function WorkspaceContent() {
  const searchParams = useSearchParams();
  const {
    currentUser,
    incidents: demoIncidents,
    notes: demoNotes,
    resolutions: demoResolutions,
    addInvestigationNote,
    recordResolution,
  } = useDemo();

  const canVerify =
    currentUser.roleTitle === "Administrator" || currentUser.roleTitle === "IT Manager";

  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [liveIncidents, setLiveIncidents] = useState<ApiIncident[]>([]);
  const [liveNotes, setLiveNotes] = useState<ApiInvestigation[]>([]);
  const [liveResolutions, setLiveResolutions] = useState<ApiResolution[]>([]);

  const activeDemo = demoIncidents.filter((i) => !i.isHistoricalOnly);
  const [selectedId, setSelectedId] = useState(
    searchParams.get("incidentId") ?? (isSupabaseConfigured ? "" : activeDemo[0]?.id ?? "INC-0042")
  );

  const [findingsInput, setFindingsInput] = useState("");
  const [actionsInput, setActionsInput] = useState("");
  const [noteSubmitting, setNoteSubmitting] = useState(false);

  const [rootCause, setRootCause] = useState("");
  const [resolutionSummary, setResolutionSummary] = useState("");
  const [isWorkaround, setIsWorkaround] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [resSubmitting, setResSubmitting] = useState(false);
  const [resSaved, setResSaved] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    setError(null);
    try {
      const incList = await api.listIncidents({ page: 1, page_size: 50 });
      setLiveIncidents(incList.items);
      const targetId = selectedId || incList.items[0]?.id || "";
      if (targetId) {
        if (!selectedId) setSelectedId(targetId);
        const [invs, ress] = await Promise.all([
          api.listInvestigations(targetId),
          api.listResolutions(targetId),
        ]);
        setLiveNotes(invs);
        setLiveResolutions(ress);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const currentInc = isSupabaseConfigured
    ? liveIncidents.find((i) => i.id === selectedId) ?? liveIncidents[0]
    : demoIncidents.find((i) => i.id === selectedId) ?? activeDemo[0];

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentInc || !findingsInput.trim() || noteSubmitting) return;
    setActionError(null);

    if (!isSupabaseConfigured) {
      addInvestigationNote(currentInc.id, findingsInput, actionsInput);
      setFindingsInput("");
      setActionsInput("");
      return;
    }

    setNoteSubmitting(true);
    try {
      await api.addInvestigation(currentInc.id, {
        findings: findingsInput.trim(),
        actions_taken: actionsInput.trim(),
      });
      setFindingsInput("");
      setActionsInput("");
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save investigation note.");
    } finally {
      setNoteSubmitting(false);
    }
  };

  const handleResolutionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentInc || !rootCause.trim() || !resolutionSummary.trim() || resSubmitting) return;
    setActionError(null);
    setResSaved(false);

    if (!isSupabaseConfigured) {
      recordResolution({
        incidentId: currentInc.id,
        rootCause,
        resolutionDescription: resolutionSummary,
        isWorkaround,
        isVerified: canVerify && isVerified,
      });
      setResSaved(true);
      return;
    }

    setResSubmitting(true);
    try {
      await api.recordResolution(currentInc.id, {
        root_cause: rootCause.trim(),
        resolution_description: resolutionSummary.trim(),
        is_workaround: isWorkaround,
        is_verified: canVerify && isVerified,
      });
      setResSaved(true);
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to record resolution.");
    } finally {
      setResSubmitting(false);
    }
  };

  const handleVerifyExisting = async (resId: string) => {
    setActionError(null);
    try {
      await api.verifyResolution(resId);
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Verification failed.");
    }
  };

  const incNumber = currentInc
    ? "incidentNumber" in currentInc
      ? currentInc.incidentNumber
      : currentInc.incident_number
    : "INC-0042";

  const notesToShow = isSupabaseConfigured
    ? liveNotes
    : demoNotes.filter((n) => n.incidentId === currentInc?.id);

  const resolutionsToShow = isSupabaseConfigured
    ? liveResolutions
    : demoResolutions.filter((r) => r.incidentId === currentInc?.id);

  return (
    <AppShell
      breadcrumbs={[{ label: "Investigation" }, { label: `Workspace • ${incNumber}` }]}
      topBarRight={
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-secondary-container text-on-secondary-container font-label text-label-md">
          <Users className="w-3.5 h-3.5" />
          Investigation Workspace
        </span>
      }
    >
      {isSupabaseConfigured && loading ? (
        <LoadingState label="Loading investigation workspace..." />
      ) : isSupabaseConfigured && error ? (
        <ErrorState error={error} onRetry={loadWorkspace} />
      ) : (
        <>
          <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="font-mono text-mono-md px-2 py-0.5 rounded-sm bg-surface-container text-on-surface">
                  {incNumber}
                </span>
                <h1 className="font-headline text-headline-lg text-on-surface">
                  {currentInc?.title ?? "Select an incident"}
                </h1>
                {currentInc && (
                  <StatusBadge
                    status={currentInc.status === "Closed" ? "Resolved" : currentInc.status}
                  />
                )}
              </div>
              <p className="font-body text-body-md text-on-surface-variant">
                Collaborative investigation log, findings, and verified resolution capture.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Switch active incident workspace"
                value={currentInc?.id ?? ""}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setResSaved(false);
                }}
                className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
              >
                {(isSupabaseConfigured ? liveIncidents : activeDemo).map((inc) => {
                  const num = "incidentNumber" in inc ? inc.incidentNumber : inc.incident_number;
                  return (
                    <option key={inc.id} value={inc.id}>
                      {num} — {inc.title}
                    </option>
                  );
                })}
              </select>
              {currentInc && (
                <Link
                  href={`/incidents/${currentInc.id}`}
                  className="inline-flex items-center gap-2 px-3 py-2 min-h-10 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg"
                >
                  Back to Incident Details
                </Link>
              )}
            </div>
          </section>

          {actionError && (
            <div role="alert" className="p-3 rounded bg-error-container text-on-error-container font-body text-body-sm">
              {actionError}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 flex flex-col gap-6">
              <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
                <h2 className="font-title text-title-lg text-on-surface">
                  Investigation Notes &amp; Findings
                </h2>
                <form onSubmit={handleNoteSubmit} className="flex flex-col gap-3">
                  <textarea
                    rows={3}
                    required
                    value={findingsInput}
                    onChange={(e) => setFindingsInput(e.target.value)}
                    placeholder="Record diagnostic findings or observed metrics..."
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                  />
                  <input
                    type="text"
                    value={actionsInput}
                    onChange={(e) => setActionsInput(e.target.value)}
                    placeholder="Actions taken (optional)"
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={noteSubmitting}
                      className="px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg disabled:opacity-60"
                    >
                      {noteSubmitting ? "Saving..." : "Add finding"}
                    </button>
                  </div>
                </form>

                <div className="flex flex-col gap-3 divide-y divide-outline-variant/60">
                  {notesToShow.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant pt-2">
                      No investigation notes recorded yet.
                    </p>
                  ) : (
                    notesToShow.map((note) => (
                      <div key={note.id} className="pt-3 first:pt-0 flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                          <span className="font-label text-label-md text-on-surface">
                            {"authorName" in note
                              ? note.authorName
                              : note.profiles?.full_name ?? "Investigator"}
                          </span>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {"timestampUtc" in note
                              ? note.timestampUtc
                              : new Date(note.created_at).toLocaleString("en-GB", { timeZone: "UTC" })}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface">{note.findings}</p>
                        {("actionsTaken" in note ? note.actionsTaken : note.actions_taken) && (
                          <p className="font-body text-body-sm text-on-surface-variant">
                            Action: {"actionsTaken" in note ? note.actionsTaken : note.actions_taken}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </article>

              {resolutionsToShow.length > 0 && (
                <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
                  <h2 className="font-title text-title-lg text-on-surface">Resolution History</h2>
                  <div className="divide-y divide-outline-variant/60">
                    {resolutionsToShow.map((r) => {
                      const verified = "isVerified" in r ? r.isVerified : r.is_verified;
                      const rc = "rootCause" in r ? r.rootCause : r.root_cause;
                      const desc =
                        "resolutionDescription" in r
                          ? r.resolutionDescription
                          : r.resolution_description;
                      return (
                        <div key={r.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-title text-title-md text-on-surface">{rc}</span>
                            {verified ? (
                              <span className="px-2 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                                Verified
                              </span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
                                  Unverified
                                </span>
                                {isSupabaseConfigured && canVerify && (
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyExisting(r.id)}
                                    className="px-2.5 py-1 rounded bg-secondary text-on-secondary font-label text-label-sm"
                                  >
                                    Verify
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant">{desc}</p>
                        </div>
                      );
                    })}
                  </div>
                </article>
              )}
            </div>

            <aside className="xl:col-span-5 flex flex-col gap-6">
              <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
                <h2 className="font-title text-title-lg text-on-surface">Resolution Capture</h2>
                {resSaved && (
                  <div role="status" className="p-3 rounded bg-success-container text-on-success-container font-body text-body-sm flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      Resolution recorded.{" "}
                      <Link href="/knowledge-base" className="underline font-semibold">
                        View Knowledge Base
                      </Link>
                    </div>
                  </div>
                )}

                <form onSubmit={handleResolutionSubmit} className="flex flex-col gap-3.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-on-surface">Confirmed root cause *</span>
                    <input
                      type="text"
                      required
                      value={rootCause}
                      onChange={(e) => setRootCause(e.target.value)}
                      placeholder="e.g., HikariCP connection pool saturation"
                      className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-on-surface">Resolution summary *</span>
                    <textarea
                      rows={3}
                      required
                      value={resolutionSummary}
                      onChange={(e) => setResolutionSummary(e.target.value)}
                      placeholder="Describe the fix or temporary workaround applied..."
                      className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isWorkaround}
                      onChange={(e) => setIsWorkaround(e.target.checked)}
                      className="rounded-sm border-outline-variant text-secondary"
                    />
                    <span className="font-body text-body-sm text-on-surface">
                      Temporary workaround (permanent fix pending)
                    </span>
                  </label>
                  {canVerify ? (
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isVerified}
                        onChange={(e) => setIsVerified(e.target.checked)}
                        className="rounded-sm border-outline-variant text-secondary"
                      />
                      <span className="font-body text-body-sm text-on-surface">
                        Verify resolution for Knowledge Base preservation
                      </span>
                    </label>
                  ) : (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Note: Verification requires IT Manager or Administrator approval.
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={resSubmitting}
                    className="w-full px-4 py-2.5 min-h-10 rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg disabled:opacity-60"
                  >
                    {resSubmitting
                      ? "Saving..."
                      : canVerify && isVerified
                        ? "Record verified resolution"
                        : "Record resolution"}
                  </button>
                </form>
              </article>
            </aside>
          </div>
        </>
      )}
    </AppShell>
  );
}

export default function InvestigationWorkspacePage() {
  return (
    <Suspense fallback={<div className="p-8 font-body text-body-md text-on-surface-variant">Loading workspace...</div>}>
      <WorkspaceContent />
    </Suspense>
  );
}
