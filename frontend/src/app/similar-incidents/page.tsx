"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

function SimilarIncidentsContent() {
  const searchParams = useSearchParams();
  const { incidents, resolutions } = useDemo();
  const activeIncidents = incidents.filter((i) => !i.isHistoricalOnly);
  const initialId = searchParams.get("incidentId") ?? activeIncidents[0]?.id ?? "INC-0042";

  const [selectedId, setSelectedId] = useState(initialId);
  const target = incidents.find((i) => i.id === selectedId) ?? activeIncidents[0];

  const matches = target?.similarMatches ?? [
    {
      incidentId: "INC-0018",
      similarityScore: 91,
      matchingSymptoms:
        "HTTP 504 timeouts, p99 latency > 2,000ms during 09:00–10:00 UTC clearing burst.",
    },
    {
      incidentId: "INC-0011",
      similarityScore: 84,
      matchingSymptoms: "Queue depth > 1,200 messages, downstream teller terminal timeouts.",
    },
  ];

  return (
    <AppShell
      breadcrumbs={[
        { label: target?.incidentNumber ?? "INC-0042", href: `/incidents/${target?.id ?? "INC-0042"}` },
        { label: "AI Analysis", href: `/ai-analysis?incidentId=${target?.id ?? "INC-0042"}` },
        { label: "Similar Historical Incidents" },
      ]}
      topBarRight={<DemoBadge label="PHASE 3 PLACEHOLDER • DEMO DATA" tone="warning" />}
    >
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Similar Historical Incidents
          </h1>
          <p className="font-body text-body-md text-on-surface-variant max-w-prose">
            Ranked historical records compared against{" "}
            <strong>{target?.incidentNumber}</strong>. Similarity scores indicate text and
            symptom overlap in demonstration data, not root-cause probability.
          </p>
        </div>

        <select
          aria-label="Select incident for historical comparison"
          value={target?.id ?? ""}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
        >
          {activeIncidents.map((inc) => (
            <option key={inc.id} value={inc.id}>
              {inc.incidentNumber} — {inc.title}
            </option>
          ))}
        </select>
      </section>

      <section className="flex flex-col gap-4">
        {matches.map((match, idx) => {
          const hist = incidents.find((i) => i.id === match.incidentId);
          const res = resolutions.find((r) => r.incidentId === match.incidentId);
          return (
            <article
              key={match.incidentId}
              className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4"
            >
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-mono text-mono-md text-secondary">
                    {match.incidentId}
                  </span>
                  <h2 className="font-title text-title-lg text-on-surface">
                    {hist?.title ?? "Historical Incident Record"}
                  </h2>
                  {res?.isVerified ? (
                    <span className="px-2 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                      Verified Resolution
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
                      Workaround / Unverified
                    </span>
                  )}
                </div>

                <span
                  className={`px-3 py-1 rounded-full font-mono text-mono-md tabular-nums ${
                    idx === 0
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-info-container text-on-info-container"
                  }`}
                >
                  {match.similarityScore}% Similarity (Demo)
                </span>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-body-sm">
                <div>
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">
                    Matching symptoms
                  </span>
                  <p className="text-on-surface">{match.matchingSymptoms}</p>
                </div>
                <div>
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">
                    {res?.isVerified ? "Confirmed root cause" : "Reported root cause"}
                  </span>
                  <p className="text-on-surface">
                    {res?.rootCause ?? "Under historical documentation."}
                  </p>
                </div>
                <div>
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">
                    {res?.isVerified ? "Verified resolution" : "Resolution / Workaround"}
                  </span>
                  <p className="text-on-surface">
                    {res?.resolutionDescription ?? "See historical detail record."}
                  </p>
                </div>
              </div>

              <footer className="pt-3 border-t border-outline-variant/60 flex items-center justify-between gap-3 flex-wrap">
                <span className="font-body text-body-sm text-on-surface-variant">
                  System: {hist?.affectedSystemName ?? "Core Banking"} • Resolved{" "}
                  {hist?.resolvedAtUtc ?? hist?.reportedAtUtc ?? "Historical"}
                </span>
                <Link
                  href={`/incidents/${match.incidentId}?mode=historical`}
                  className="font-label text-label-lg text-secondary hover:underline"
                >
                  Open historical record (read-only)
                </Link>
              </footer>
            </article>
          );
        })}
      </section>
    </AppShell>
  );
}

export default function SimilarIncidentsPage() {
  return (
    <Suspense fallback={<div className="p-8 font-body text-body-md text-on-surface-variant">Loading similar incidents...</div>}>
      <SimilarIncidentsContent />
    </Suspense>
  );
}
