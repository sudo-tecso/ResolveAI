"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ShieldAlert, Sparkles } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

function AIAnalysisContent() {
  const searchParams = useSearchParams();
  const { incidents, analyses, runDemoAIAnalysis } = useDemo();
  const activeIncidents = incidents.filter((i) => !i.isHistoricalOnly);
  const initialId = searchParams.get("incidentId") ?? activeIncidents[0]?.id ?? "INC-0042";

  const [selectedId, setSelectedId] = useState(initialId);
  const [isGenerating, setIsGenerating] = useState(false);

  const selectedIncident = incidents.find((i) => i.id === selectedId) ?? activeIncidents[0];
  const analysis = analyses.find((a) => a.incidentId === selectedIncident?.id);

  const handleTriggerDemoAnalysis = () => {
    if (!selectedIncident) return;
    setIsGenerating(true);
    setTimeout(() => {
      runDemoAIAnalysis(selectedIncident.id);
      setIsGenerating(false);
    }, 350);
  };

  return (
    <AppShell
      breadcrumbs={[
        { label: "Intelligence" },
        {
          label: selectedIncident ? `${selectedIncident.incidentNumber} • AI Analysis` : "AI Analysis",
        },
      ]}
      topBarRight={<DemoBadge label="PHASE 3 PLACEHOLDER • DEMO AI" tone="warning" />}
    >
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-headline text-headline-lg text-on-surface">
              AI Incident Analysis
            </h1>
            {selectedIncident && (
              <Link
                href={`/incidents/${selectedIncident.id}`}
                className="font-mono text-mono-md px-2 py-0.5 rounded-sm bg-surface-container text-secondary hover:underline"
              >
                {selectedIncident.incidentNumber}
              </Link>
            )}
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            Model:{" "}
            <span className="font-mono">{analysis?.modelName ?? "Demo-Llama3.1-8B-Local"}</span> •{" "}
            {analysis
              ? `Generated ${analysis.generatedAtUtc} • Simulated Phase 1 output`
              : "No demo analysis run yet for this incident"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select incident for AI analysis"
            value={selectedIncident?.id ?? ""}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
          >
            {activeIncidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.incidentNumber} — {inc.title}
              </option>
            ))}
          </select>

          <Link
            href={`/similar-incidents?incidentId=${selectedIncident?.id ?? "INC-0042"}`}
            className="inline-flex items-center gap-2 px-3 py-2 min-h-10 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors"
          >
            View Similar Incidents ({selectedIncident?.similarMatches?.length ?? 2})
          </Link>
          <Link
            href={`/recommendations?incidentId=${selectedIncident?.id ?? "INC-0042"}`}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg shadow-xs transition-colors"
          >
            <span>Review AI Recommendations</span>
            <ArrowRight className="w-[18px] h-[18px]" />
          </Link>
        </div>
      </section>

      {!analysis ? (
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-3">
          <Sparkles className="w-7 h-7 text-secondary" />
          <h2 className="font-title text-title-lg text-on-surface">
            Demo AI Analysis Ready to Simulate
          </h2>
          <p className="font-body text-body-md text-on-surface-variant max-w-lg">
            Click below to generate a Phase 1 demonstration analysis for{" "}
            <span className="font-mono">{selectedIncident?.incidentNumber}</span> using synthetic
            historical matches.
          </p>
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleTriggerDemoAnalysis}
            className="px-4 py-2 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg disabled:opacity-60"
          >
            {isGenerating ? "Generating demo analysis..." : "Run Demo AI Analysis"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 flex flex-col gap-6">
            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-lg text-on-surface">
                  Structured Interpretation (Demo)
                </h2>
                <span className="font-label text-label-md text-secondary">DEMO AI ANALYSIS</span>
              </div>
              <p className="font-body text-body-md text-on-surface-variant leading-relaxed">
                {analysis.summary}
              </p>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
              <h2 className="font-title text-title-lg text-on-surface">
                Potential Root Causes &amp; Supporting Evidence (Hypotheses)
              </h2>
              <div className="flex flex-col gap-3">
                {analysis.potentialCauses.map((cause) => (
                  <div
                    key={cause.id}
                    className="p-4 rounded bg-surface-container-low/60 border border-outline-variant/80 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="font-title text-title-md text-on-surface">{cause.title}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-sm font-label text-label-md ${
                          cause.relevance === "High Relevance"
                            ? "bg-secondary-container text-on-secondary-container"
                            : "bg-info-container text-on-info-container"
                        }`}
                      >
                        {cause.relevance} (Demo)
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Supporting evidence: {cause.evidence}
                    </p>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <aside className="xl:col-span-4 flex flex-col gap-6">
            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <h2 className="font-title text-title-lg text-on-surface">
                Suggested Classification
              </h2>
              <dl className="divide-y divide-outline-variant/60 text-body-sm">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-on-surface-variant">Domain</dt>
                  <dd className="font-medium text-on-surface">{analysis.domain}</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-on-surface-variant">Failure Mode</dt>
                  <dd className="font-medium text-on-surface">{analysis.failureMode}</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-on-surface-variant">Suggested Priority</dt>
                  <dd className="font-label text-error">{analysis.suggestedPriority}</dd>
                </div>
              </dl>
            </article>

            <article className="bg-warning-container/40 border border-warning/20 rounded-md p-6 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-on-warning-container">
                <ShieldAlert className="w-5 h-5" />
                <h2 className="font-title text-title-md">Confidence &amp; Limitations</h2>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
                {analysis.limitationsNote}
              </p>
            </article>
          </aside>
        </div>
      )}
    </AppShell>
  );
}

export default function AIAnalysisPage() {
  return (
    <Suspense fallback={<div className="p-8 font-body text-body-md text-on-surface-variant">Loading AI analysis...</div>}>
      <AIAnalysisContent />
    </Suspense>
  );
}
