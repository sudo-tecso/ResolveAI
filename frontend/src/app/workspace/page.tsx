"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RecommendationStatusBadge, StatusBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

function WorkspaceContent() {
  const searchParams = useSearchParams();
  const {
    incidents,
    notes,
    recommendations,
    resolutions,
    addInvestigationNote,
    recordResolution,
    updateRecommendationStatus,
  } = useDemo();

  const activeIncidents = incidents.filter((i) => !i.isHistoricalOnly);
  const initialId = searchParams.get("incidentId") ?? activeIncidents[0]?.id ?? "INC-0042";

  const [selectedId, setSelectedId] = useState(initialId);
  const incident = incidents.find((i) => i.id === selectedId) ?? activeIncidents[0];

  const [findingsInput, setFindingsInput] = useState("");
  const [actionsInput, setActionsInput] = useState("");

  const existingRes = resolutions.find((r) => r.incidentId === incident?.id);
  const [rootCause, setRootCause] = useState(
    existingRes?.rootCause ?? "HikariCP connection pool saturation under clearing burst"
  );
  const [resolutionSummary, setResolutionSummary] = useState(
    existingRes?.resolutionDescription ??
      "Increased HikariCP maxPoolSize to 64 and re-routed read-heavy ledger queries to primary replica."
  );
  const [isWorkaround, setIsWorkaround] = useState(existingRes?.isWorkaround ?? false);
  const [isVerified, setIsVerified] = useState(existingRes?.isVerified ?? true);
  const [resSaved, setResSaved] = useState(false);

  const incidentNotes = notes.filter((n) => n.incidentId === incident?.id);
  const incidentRecs = recommendations.filter((r) => r.incidentId === incident?.id);

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident || !findingsInput.trim()) return;
    addInvestigationNote(incident.id, findingsInput, actionsInput);
    setFindingsInput("");
    setActionsInput("");
  };

  const handleResolutionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident || !rootCause.trim() || !resolutionSummary.trim()) return;
    recordResolution({
      incidentId: incident.id,
      rootCause,
      resolutionDescription: resolutionSummary,
      isWorkaround,
      isVerified,
    });
    setResSaved(true);
  };

  return (
    <AppShell
      breadcrumbs={[
        { label: "Investigation" },
        { label: `Workspace • ${incident?.incidentNumber ?? "INC-0042"}` },
      ]}
      topBarRight={
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-secondary-container text-on-secondary-container font-label text-label-md">
          <Users className="w-3.5 h-3.5" />
          3 Specialists Active
        </span>
      }
    >
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-mono text-mono-md px-2 py-0.5 rounded-sm bg-surface-container text-on-surface">
              {incident?.incidentNumber}
            </span>
            <h1 className="font-headline text-headline-lg text-on-surface">{incident?.title}</h1>
            {incident && <StatusBadge status={incident.status} />}
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            Collaborative investigation log, findings, AI recommendation tracking, and verified
            resolution capture.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Switch active incident workspace"
            value={incident?.id ?? ""}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setResSaved(false);
            }}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
          >
            {activeIncidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.incidentNumber} — {inc.title}
              </option>
            ))}
          </select>

          {incident && (
            <Link
              href={`/incidents/${incident.id}`}
              className="inline-flex items-center gap-2 px-3 py-2 min-h-10 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg"
            >
              Back to Incident Details
            </Link>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Findings, Notes & Linked AI Recommendations */}
        <div className="xl:col-span-7 flex flex-col gap-6">
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">
              Investigation Notes &amp; Findings
            </h2>

            <form onSubmit={handleNoteSubmit} className="flex flex-col gap-3">
              <textarea
                rows={3}
                value={findingsInput}
                onChange={(e) => setFindingsInput(e.target.value)}
                placeholder="Record diagnostic findings or observed metrics..."
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none"
              />
              <input
                type="text"
                value={actionsInput}
                onChange={(e) => setActionsInput(e.target.value)}
                placeholder="Actions taken (optional, e.g., Captured JVM thread dump)"
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface placeholder:text-on-surface-variant/70 focus:border-secondary focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg transition-colors"
                >
                  Add finding (Demo)
                </button>
              </div>
            </form>

            <div className="flex flex-col gap-3 divide-y divide-outline-variant/60">
              {incidentNotes.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant pt-2">
                  No investigation notes recorded yet for {incident?.incidentNumber}.
                </p>
              ) : (
                incidentNotes.map((note) => (
                  <div key={note.id} className="pt-3 first:pt-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-on-surface">
                        {note.authorName} ({note.authorRole})
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {note.timestampUtc}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface">{note.findings}</p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Action: {note.actionsTaken}
                    </p>
                  </div>
                ))
              )}
            </div>
          </article>

          {/* Linked AI Recommendations */}
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">
                AI Recommendations Checklist (Demo)
              </h2>
              <Link
                href={`/recommendations?incidentId=${incident?.id ?? "INC-0042"}`}
                className="font-label text-label-md text-secondary hover:underline"
              >
                Full details
              </Link>
            </div>
            {incidentRecs.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                No recommendations generated yet for this incident.
              </p>
            ) : (
              <div className="divide-y divide-outline-variant/60">
                {incidentRecs.map((rec) => (
                  <div key={rec.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-title text-title-md text-on-surface">{rec.title}</span>
                      <RecommendationStatusBadge status={rec.status} />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateRecommendationStatus(rec.id, "Accepted")}
                        className="px-2.5 py-1 rounded bg-surface-container-low border border-outline-variant font-label text-label-sm hover:bg-surface-container"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => updateRecommendationStatus(rec.id, "Completed")}
                        className="px-2.5 py-1 rounded bg-surface-container-low border border-outline-variant font-label text-label-sm hover:bg-surface-container"
                      >
                        Complete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>
        </div>

        {/* Right 5 cols: Resolution Capture Panel */}
        <aside className="xl:col-span-5 flex flex-col gap-6">
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">Resolution Capture</h2>
              <span className="font-label text-label-md text-secondary">Demo</span>
            </div>

            {resSaved && (
              <div
                role="status"
                className="p-3 rounded bg-success-container text-on-success-container font-body text-body-sm flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <div>
                  Resolution recorded in demo session.{" "}
                  <Link href="/knowledge-base" className="underline font-semibold">
                    View in Knowledge Base
                  </Link>{" "}
                  or{" "}
                  <Link href={`/incidents/${incident?.id}`} className="underline font-semibold">
                    Return to Incident Details
                  </Link>
                  .
                </div>
              </div>
            )}

            <form onSubmit={handleResolutionSubmit} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">
                  Confirmed root cause
                </span>
                <input
                  type="text"
                  required
                  value={rootCause}
                  onChange={(e) => setRootCause(e.target.value)}
                  className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">
                  Resolution summary
                </span>
                <textarea
                  rows={3}
                  required
                  value={resolutionSummary}
                  onChange={(e) => setResolutionSummary(e.target.value)}
                  className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
                />
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isWorkaround}
                  onChange={(e) => setIsWorkaround(e.target.checked)}
                  className="rounded-sm border-outline-variant text-secondary focus:ring-secondary"
                />
                <span className="font-body text-body-sm text-on-surface">
                  Temporary workaround (permanent fix still required)
                </span>
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isVerified}
                  onChange={(e) => setIsVerified(e.target.checked)}
                  className="rounded-sm border-outline-variant text-secondary focus:ring-secondary"
                />
                <span className="font-body text-body-sm text-on-surface">
                  Verify resolution for Knowledge Base preservation
                </span>
              </label>

              <button
                type="submit"
                className="w-full px-4 py-2.5 min-h-10 rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors"
              >
                {isVerified ? "Record verified resolution" : "Record unverified resolution"}
              </button>
            </form>
          </article>
        </aside>
      </div>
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
