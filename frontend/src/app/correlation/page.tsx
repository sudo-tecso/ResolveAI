"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

export default function IncidentCorrelationPage() {
  const { clusters, incidents, updateClusterStatus } = useDemo();

  return (
    <AppShell
      breadcrumbs={[{ label: "Intelligence" }, { label: "Incident Correlation" }]}
      topBarRight={<DemoBadge label="PHASE 4 PLACEHOLDER • DEMO" tone="warning" />}
    >
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-on-surface">Incident Correlation</h1>
        <p className="font-body text-body-md text-on-surface-variant max-w-prose">
          Potential incident clusters that may share a common underlying cause. Correlations are
          hypotheses pending human validation.
        </p>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {clusters.map((cluster) => (
          <article
            key={cluster.id}
            className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col justify-between gap-5"
          >
            <div className="flex flex-col gap-4">
              <header className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-mono-md text-secondary">
                    {cluster.code} • {cluster.timeWindowUtc}
                  </span>
                  <h2 className="font-title text-title-lg text-on-surface">{cluster.title}</h2>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-sm font-label text-label-md shrink-0 ${
                    cluster.verificationStatus === "Validated"
                      ? "bg-success-container text-on-success-container"
                      : cluster.verificationStatus === "Dismissed"
                        ? "bg-error-container text-on-error-container"
                        : "bg-warning-container text-on-warning-container"
                  }`}
                >
                  {cluster.verificationStatus}
                </span>
              </header>

              <p className="font-body text-body-sm text-on-surface-variant">
                <strong>Suspected common cause:</strong> {cluster.suspectedCommonCause}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-body-sm p-3 rounded bg-surface-container-low/60 border border-outline-variant/60">
                <div>
                  <span className="font-label text-label-md text-on-surface-variant block">
                    Common systems
                  </span>
                  <span className="text-on-surface">{cluster.sharedSystem}</span>
                </div>
                <div>
                  <span className="font-label text-label-md text-on-surface-variant block">
                    Shared symptoms
                  </span>
                  <span className="text-on-surface">{cluster.sharedSymptoms}</span>
                </div>
              </div>

              <p className="font-body text-body-sm text-on-surface-variant">
                <strong>Supporting evidence:</strong> {cluster.evidenceSummary}
              </p>

              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-on-surface-variant">
                  Related incidents
                </span>
                <div className="flex flex-wrap gap-2">
                  {cluster.relatedIncidentIds.map((incId) => {
                    const inc = incidents.find((i) => i.id === incId);
                    return (
                      <Link
                        key={incId}
                        href={`/incidents/${incId}`}
                        className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant font-mono text-mono-md text-secondary hover:border-secondary transition-colors"
                      >
                        {incId} • {inc?.affectedSystemName ?? "View"}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>

            <footer className="pt-3 border-t border-outline-variant/60 flex items-center justify-between gap-2 flex-wrap">
              <span className="font-body text-body-sm text-on-surface-variant">
                Human verification required
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateClusterStatus(cluster.id, "Validated")}
                  className="px-3 py-1.5 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-md transition-colors"
                >
                  Validate cluster
                </button>
                <button
                  type="button"
                  onClick={() => updateClusterStatus(cluster.id, "Dismissed")}
                  className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-error hover:bg-error-container/40 font-label text-label-md transition-colors"
                >
                  Dismiss
                </button>
              </div>
            </footer>
          </article>
        ))}
      </section>
    </AppShell>
  );
}
