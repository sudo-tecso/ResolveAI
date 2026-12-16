"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  GitCompare,
  Lock,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge, SeverityBadge, StatusBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";
import { IncidentStatus } from "@/types/resolveai";

function IncidentDetailsContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const isHistoricalMode = searchParams.get("mode") === "historical";

  const {
    incidents,
    notes,
    resolutions,
    users,
    updateIncidentStatus,
    updateIncidentAssignee,
  } = useDemo();

  const incident = incidents.find((i) => i.id === params.id);

  if (!incident) {
    return (
      <AppShell breadcrumbs={[{ label: "All Incidents", href: "/incidents" }, { label: "Not Found" }]}>
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-3">
          <h1 className="font-headline text-headline-lg text-on-surface">Incident not found</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            No demonstration incident matched ID <span className="font-mono">{params.id}</span>.
          </p>
          <Link
            href="/incidents"
            className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-lg"
          >
            Back to All Incidents
          </Link>
        </div>
      </AppShell>
    );
  }

  const readOnly = isHistoricalMode || Boolean(incident.isHistoricalOnly);
  const incidentNotes = notes.filter((n) => n.incidentId === incident.id);
  const resolution = resolutions.find((r) => r.incidentId === incident.id);

  return (
    <AppShell
      breadcrumbs={[
        { label: "All Incidents", href: "/incidents" },
        { label: incident.incidentNumber },
      ]}
      topBarRight={
        <Link
          href={`/ai-analysis?incidentId=${incident.id}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary-container transition-colors"
        >
          <BrainCircuit className="w-4 h-4" />
          <span>Open AI Analysis</span>
        </Link>
      }
    >
      {/* Historical Read-Only Notice */}
      {readOnly && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface-variant">
          <Lock className="w-4 h-4 text-secondary shrink-0" />
          <p className="font-body text-body-sm">
            <strong>Historical Reference Mode (Read-Only):</strong> Viewing archived incident{" "}
            <span className="font-mono">{incident.incidentNumber}</span> for root-cause and
            resolution comparison.
          </p>
        </div>
      )}

      {/* Header & Contextual Actions */}
      <section className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/incidents"
              className="inline-flex items-center gap-1 font-label text-label-md text-secondary hover:underline mr-1"
            >
              <ArrowLeft className="w-4 h-4" />
              Queue
            </Link>
            <span className="font-mono text-mono-md px-2 py-0.5 rounded-sm bg-surface-container text-on-surface">
              {incident.incidentNumber}
            </span>
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            <DemoBadge label="Demo record" />
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">{incident.title}</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Reported {incident.reportedAtUtc} UTC by {incident.reportedBy} •{" "}
            {incident.affectedSystemName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/similar-incidents?incidentId=${incident.id}`}
            className="inline-flex items-center gap-2 px-3 py-2 min-h-10 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors"
          >
            <GitCompare className="w-[18px] h-[18px]" />
            <span>Similar Incidents ({incident.similarMatches?.length ?? 2})</span>
          </Link>
          <Link
            href={`/recommendations?incidentId=${incident.id}`}
            className="inline-flex items-center gap-2 px-3 py-2 min-h-10 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors"
          >
            <ClipboardCheck className="w-[18px] h-[18px]" />
            <span>AI Recommendations</span>
          </Link>
          {!readOnly && (
            <Link
              href={`/workspace?incidentId=${incident.id}`}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg shadow-xs transition-colors"
            >
              <FlaskConical className="w-[18px] h-[18px]" />
              <span>Open Workspace</span>
            </Link>
          )}
        </div>
      </section>

      {/* Two-Column Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 flex flex-col gap-6">
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
            <h2 className="font-title text-title-lg text-on-surface">Problem Description</h2>
            <p className="font-body text-body-md text-on-surface-variant leading-relaxed">
              {incident.description}
            </p>
          </article>

          {/* Verified / Recorded Resolution (if present) */}
          {resolution && (
            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-title text-title-lg text-on-surface">
                  Root Cause &amp; Resolution
                </h2>
                {resolution.isVerified ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified Fix ({resolution.verifiedBy})
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
                    {resolution.isWorkaround ? "Workaround • Unverified" : "Unverified"}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-body-sm">
                <div className="p-3 rounded bg-surface-container-low/60 border border-outline-variant/60">
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">
                    Confirmed root cause
                  </span>
                  <p className="text-on-surface">{resolution.rootCause}</p>
                </div>
                <div className="p-3 rounded bg-surface-container-low/60 border border-outline-variant/60">
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">
                    Resolution summary
                  </span>
                  <p className="text-on-surface">{resolution.resolutionDescription}</p>
                </div>
              </div>
            </article>
          )}

          {/* Investigation Timeline */}
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">Investigation Timeline</h2>
              <span className="font-label text-label-md text-secondary">Demo session</span>
            </div>
            <ol className="flex flex-col gap-4 border-l-2 border-outline-variant/80 pl-4 ml-2">
              {incident.timeline.map((event) => (
                <li key={event.id} className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-label text-label-md text-on-surface">{event.title}</span>
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {event.timestampUtc}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant">{event.detail}</p>
                </li>
              ))}
            </ol>
          </article>

          {/* Investigation Notes Preview */}
          {incidentNotes.length > 0 && (
            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">
                  Recent Investigation Notes ({incidentNotes.length})
                </h2>
                {!readOnly && (
                  <Link
                    href={`/workspace?incidentId=${incident.id}`}
                    className="font-label text-label-md text-secondary hover:underline"
                  >
                    Add note in Workspace
                  </Link>
                )}
              </div>
              <div className="divide-y divide-outline-variant/60">
                {incidentNotes.map((note) => (
                  <div key={note.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-on-surface">
                        {note.authorName} ({note.authorRole})
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {note.timestampUtc}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {note.findings}
                    </p>
                  </div>
                ))}
              </div>
            </article>
          )}

          {/* Related & Historical Incidents */}
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">
                Related &amp; Historical Incidents
              </h2>
              <Link
                href={`/similar-incidents?incidentId=${incident.id}`}
                className="font-label text-label-md text-secondary hover:underline"
              >
                Compare all
              </Link>
            </div>
            <div className="divide-y divide-outline-variant/60">
              {(incident.similarMatches ?? [
                {
                  incidentId: "INC-0018",
                  similarityScore: 91,
                  matchingSymptoms: "Settlement API Connection Pool Exhaustion",
                },
              ]).map((match) => {
                const target = incidents.find((i) => i.id === match.incidentId);
                return (
                  <Link
                    key={match.incidentId}
                    href={`/incidents/${match.incidentId}?mode=historical`}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 hover:opacity-80"
                  >
                    <div className="flex flex-col">
                      <span className="font-mono text-mono-md text-secondary">
                        {match.incidentId} • {match.similarityScore}% Similarity (Demo)
                      </span>
                      <span className="font-title text-title-md text-on-surface">
                        {target?.title ?? match.matchingSymptoms}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md shrink-0">
                      {target?.status ?? "Historical"}
                    </span>
                  </Link>
                );
              })}
            </div>
          </article>
        </div>

        {/* Right 4 cols: Metadata & Demo Lifecycle Controls */}
        <aside className="xl:col-span-4 flex flex-col gap-6">
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">Incident Record</h2>

            {!readOnly && (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Lifecycle status (Demo)
                  </span>
                  <select
                    value={incident.status}
                    onChange={(e) =>
                      updateIncidentStatus(incident.id, e.target.value as IncidentStatus)
                    }
                    className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
                  >
                    <option value="Open">Open</option>
                    <option value="Investigating">Investigating</option>
                    <option value="Pending">Pending</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Assigned specialist (Demo)
                  </span>
                  <select
                    value={incident.assignedTo}
                    onChange={(e) => updateIncidentAssignee(incident.id, e.target.value)}
                    className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
                  >
                    <option value="Unassigned">Unassigned</option>
                    {users.map((u) => (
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
                <dd className="font-medium text-on-surface">{incident.affectedSystemName}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-on-surface-variant">Environment</dt>
                <dd className="font-mono text-mono-md text-on-surface">{incident.environment}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-on-surface-variant">AI Status</dt>
                <dd className="font-label text-label-md text-secondary">{incident.aiStatus}</dd>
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
