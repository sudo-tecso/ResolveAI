"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge, RecommendationStatusBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

function AIRecommendationsContent() {
  const searchParams = useSearchParams();
  const { incidents, recommendations, updateRecommendationStatus } = useDemo();
  const activeIncidents = incidents.filter((i) => !i.isHistoricalOnly);
  const initialId = searchParams.get("incidentId") ?? activeIncidents[0]?.id ?? "INC-0042";

  const [selectedId, setSelectedId] = useState(initialId);
  const target = incidents.find((i) => i.id === selectedId) ?? activeIncidents[0];
  const recs = recommendations.filter((r) => r.incidentId === target?.id);

  return (
    <AppShell
      breadcrumbs={[
        { label: `AI Analysis (${target?.incidentNumber ?? "INC-0042"})`, href: `/ai-analysis?incidentId=${target?.id ?? "INC-0042"}` },
        { label: "AI Recommendations" },
      ]}
      topBarRight={
        <Link
          href={`/workspace?incidentId=${target?.id ?? "INC-0042"}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary-container transition-colors"
        >
          Open Investigation Workspace
        </Link>
      }
    >
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-headline text-headline-lg text-on-surface">
              AI Troubleshooting Recommendations
            </h1>
            <DemoBadge label="PHASE 3 PLACEHOLDER • DEMO AI" tone="warning" />
          </div>
          <p className="font-body text-body-md text-on-surface-variant max-w-prose">
            Advisory investigation steps for <strong>{target?.incidentNumber}</strong>. ResolveAI
            does not execute operational commands; engineers review and apply actions manually.
          </p>
        </div>

        <select
          aria-label="Select incident for recommendations"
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

      {recs.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-3">
          <h2 className="font-title text-title-lg text-on-surface">
            No demo recommendations generated yet
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Run Demo AI Analysis for {target?.incidentNumber} first to generate advisory steps.
          </p>
          <Link
            href={`/ai-analysis?incidentId=${target?.id ?? "INC-0042"}`}
            className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-lg"
          >
            Go to AI Analysis
          </Link>
        </div>
      ) : (
        <section className="flex flex-col gap-4">
          {recs.map((rec) => (
            <article
              key={rec.id}
              className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4"
            >
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <span
                    className={`px-2.5 py-0.5 rounded-sm font-label text-label-md ${
                      rec.priorityOrder === 1
                        ? "bg-error-container text-on-error-container"
                        : "bg-warning-container text-on-warning-container"
                    }`}
                  >
                    Priority {rec.priorityOrder}
                  </span>
                  <h2 className="font-title text-title-lg text-on-surface">{rec.title}</h2>
                </div>
                <RecommendationStatusBadge status={rec.status} />
              </header>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-body-sm">
                <div>
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">
                    Why suggested &amp; evidence
                  </span>
                  <p className="text-on-surface">
                    {rec.whySuggested} (Ref:{" "}
                    <Link
                      href={`/incidents/${rec.supportingIncidentId}?mode=historical`}
                      className="font-mono text-secondary hover:underline"
                    >
                      {rec.supportingIncidentId}
                    </Link>
                    )
                  </p>
                </div>
                <div>
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">
                    Expected finding
                  </span>
                  <p className="text-on-surface">{rec.expectedFinding}</p>
                </div>
                <div>
                  <span className="font-label text-label-md text-on-surface-variant block mb-1">
                    Risks &amp; cautions
                  </span>
                  <p className="text-warning">{rec.risksAndCautions}</p>
                </div>
              </div>

              <footer className="pt-3 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
                <span className="font-body text-body-sm text-on-surface-variant">
                  Confidence: {rec.confidence} (Demo)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateRecommendationStatus(rec.id, "Accepted")}
                    className="px-3 py-1.5 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-md transition-colors"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => updateRecommendationStatus(rec.id, "Completed")}
                    className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container transition-colors"
                  >
                    Mark completed
                  </button>
                  <button
                    type="button"
                    onClick={() => updateRecommendationStatus(rec.id, "Rejected")}
                    className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-error font-label text-label-md hover:bg-error-container/40 transition-colors"
                  >
                    Reject
                  </button>
                </div>
              </footer>
            </article>
          ))}
        </section>
      )}
    </AppShell>
  );
}

export default function AIRecommendationsPage() {
  return (
    <Suspense fallback={<div className="p-8 font-body text-body-md text-on-surface-variant">Loading recommendations...</div>}>
      <AIRecommendationsContent />
    </Suspense>
  );
}
