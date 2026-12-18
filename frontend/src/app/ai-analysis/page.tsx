"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiAIAnalysisBundle, ApiError, ApiIncident } from "@/services/api";

function AIAnalysisContent() {
  const searchParams = useSearchParams();
  const { currentUser, incidents: demoIncidents, analyses, runDemoAIAnalysis } = useDemo();
  const activeDemo = demoIncidents.filter((i) => !i.isHistoricalOnly);
  const initialId =
    searchParams.get("incidentId") ?? (isSupabaseConfigured ? "" : activeDemo[0]?.id ?? "INC-0042");

  const [selectedId, setSelectedId] = useState(initialId);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [liveIncidents, setLiveIncidents] = useState<ApiIncident[]>([]);
  const [bundle, setBundle] = useState<ApiAIAnalysisBundle | null>(null);
  const [isTriggering, setIsTriggering] = useState(false);

  const canAnalyze = currentUser.roleTitle !== "Read Only User";

  const loadLive = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    setError(null);
    try {
      const incList = await api.listIncidents({ page: 1, page_size: 50 });
      setLiveIncidents(incList.items);
      const targetId = selectedId || incList.items[0]?.id || "";
      if (targetId) {
        if (!selectedId) setSelectedId(targetId);
        const b = await api.getAIAnalysis(targetId);
        setBundle(b);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void loadLive();
  }, [loadLive]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const jobStatus = bundle?.latest_job?.status;
    if (jobStatus !== "queued" && jobStatus !== "running" && jobStatus !== "processing") return;
    const timer = setInterval(() => {
      void api.getAIAnalysis(bundle!.incident_id).then(setBundle).catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [bundle]);

  const handleTrigger = async () => {
    if (!selectedId || isTriggering || !canAnalyze) return;
    if (!isSupabaseConfigured) {
      runDemoAIAnalysis(selectedId);
      return;
    }
    setIsTriggering(true);
    setActionMsg(null);
    try {
      const job = await api.reanalyzeIncident(selectedId);
      setActionMsg(
        job.deduplicated
          ? "An active analysis job is already queued or running."
          : "AI re-analysis queued asynchronously."
      );
      const updated = await api.getAIAnalysis(selectedId);
      setBundle(updated);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setActionMsg(err.message);
      } else {
        setError(err);
      }
    } finally {
      setIsTriggering(false);
    }
  };

  const demoInc = !isSupabaseConfigured
    ? demoIncidents.find((i) => i.id === selectedId) ?? activeDemo[0]
    : null;
  const demoAnalysis = !isSupabaseConfigured
    ? analyses.find((a) => a.incidentId === demoInc?.id)
    : null;

  const liveJob = bundle?.latest_job;
  const liveAna = bundle?.analysis;
  const structured = liveAna?.structured_output ?? null;
  const activeIncId = isSupabaseConfigured ? bundle?.incident_id ?? selectedId : demoInc?.id ?? "INC-0042";
  const activeIncNum = isSupabaseConfigured ? bundle?.incident_number ?? "INC" : demoInc?.incidentNumber ?? "INC-0042";

  const sourceIdByNumber = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of bundle?.sources ?? []) {
      const num = s.incidents?.incident_number;
      if (num && s.source_incident_id) {
        map.set(num.toUpperCase(), s.source_incident_id);
      }
    }
    return map;
  }, [bundle?.sources]);

  const isJobActive =
    liveJob?.status === "queued" || liveJob?.status === "running" || liveJob?.status === "processing";

  return (
    <AppShell
      breadcrumbs={[{ label: "Intelligence" }, { label: `${activeIncNum} • AI Analysis` }]}
      topBarRight={
        <DemoBadge
          label={isSupabaseConfigured ? "AI HYPOTHESIS • ADVISORY ONLY" : "DEMO AI ANALYSIS"}
          tone="warning"
        />
      }
    >
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-headline text-headline-lg text-on-surface">AI Incident Analysis</h1>
            <Link
              href={`/incidents/${activeIncId}`}
              className="font-mono text-mono-md px-2 py-0.5 rounded-sm bg-surface-container text-secondary hover:underline"
            >
              {activeIncNum}
            </Link>
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            Model:{" "}
            <span className="font-mono">
              {isSupabaseConfigured
                ? liveAna?.model_name ?? liveJob?.model_name ?? "gemma4:e4b"
                : demoAnalysis?.modelName ?? "Demo-Llama3.1-8B-Local"}
            </span>
            {isSupabaseConfigured && liveAna && (
              <span className="ml-3 font-mono text-mono-sm text-on-surface-variant">
                prompt {liveAna.prompt_version} • retrieval {liveAna.retrieval_version ?? "v1.0"}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select incident for AI analysis"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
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

          <Link
            href={`/similar-incidents?incidentId=${activeIncId}`}
            className="inline-flex items-center gap-2 px-3 py-2 min-h-10 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg"
          >
            Similar Incidents
          </Link>
          <Link
            href={`/recommendations?incidentId=${activeIncId}`}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg shadow-xs"
          >
            <span>AI Recommendations</span>
            <ArrowRight className="w-[18px] h-[18px]" />
          </Link>
        </div>
      </section>

      <div className="p-3.5 rounded-md bg-surface-container-low border border-outline-variant/80 flex items-start gap-2.5 text-body-sm text-on-surface-variant">
        <ShieldAlert className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
        <p>
          <strong>AI-Generated vs. Confirmed Facts:</strong> AI summaries and root-cause hypotheses are
          advisory only and must be validated by an engineer. Only records marked{" "}
          <span className="font-semibold text-on-surface">Verified Historical Resolution</span> represent
          confirmed facts.
        </p>
      </div>

      {actionMsg && (
        <div className="p-3 rounded-md bg-secondary-container/40 border border-secondary/20 text-body-sm text-on-surface">
          {actionMsg}
        </div>
      )}

      {isSupabaseConfigured && loading ? (
        <LoadingState label="Loading AI analysis..." />
      ) : isSupabaseConfigured && error ? (
        <ErrorState error={error} onRetry={loadLive} />
      ) : isSupabaseConfigured && isJobActive ? (
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 text-secondary animate-spin" />
          <h2 className="font-title text-title-lg text-on-surface">
            Asynchronous AI Analysis In Progress ({liveJob?.status})
          </h2>
          <p className="font-body text-body-md text-on-surface-variant max-w-lg">
            Attempt {(liveJob?.attempt_count ?? 0) || 1} of {liveJob?.max_attempts ?? 3}. Searching
            historical incidents via pgvector and synthesizing advisory hypotheses with local Ollama (
            <span className="font-mono">{liveJob?.model_name}</span>)...
          </p>
        </div>
      ) : isSupabaseConfigured && liveJob?.status === "failed" && !liveAna ? (
        <div className="bg-error-container border border-error/20 rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-title text-title-md text-on-error-container">AI Analysis Job Failed</h2>
            <p className="font-body text-body-sm text-on-error-container">
              {liveJob.error_message || "Local AI analysis could not be completed."}
            </p>
          </div>
          {canAnalyze && (
            <button
              type="button"
              disabled={isTriggering}
              onClick={handleTrigger}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-md"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Analysis
            </button>
          )}
        </div>
      ) : !(isSupabaseConfigured ? liveAna : demoAnalysis) ? (
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-3">
          <Sparkles className="w-7 h-7 text-secondary" />
          <h2 className="font-title text-title-lg text-on-surface">No AI Analysis Recorded Yet</h2>
          {canAnalyze ? (
            <button
              type="button"
              disabled={isTriggering}
              onClick={handleTrigger}
              className="px-4 py-2 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg"
            >
              {isTriggering ? "Queueing..." : "Run AI Analysis"}
            </button>
          ) : (
            <p className="font-body text-body-sm text-on-surface-variant">
              Read-only users can view completed analyses once triggered by an engineer.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 flex flex-col gap-6">
            {structured?.insufficient_evidence && (
              <div className="p-4 rounded-md bg-warning-container/60 border border-warning/30 flex items-start gap-2.5">
                <HelpCircle className="w-5 h-5 text-on-warning-container shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-title text-title-md text-on-warning-container">
                    Insufficient Historical Evidence
                  </h2>
                  <p className="font-body text-body-sm text-on-warning-container mt-0.5">
                    No strong verified historical matches were retrieved. Treat all hypotheses below as
                    unverified starting points and collect additional diagnostic logs.
                  </p>
                </div>
              </div>
            )}

            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <h2 className="font-title text-title-lg text-on-surface">AI Incident Summary</h2>
                  <DemoBadge label="AI-GENERATED" tone="warning" />
                </div>
                {canAnalyze && (
                  <button
                    type="button"
                    disabled={isTriggering}
                    onClick={handleTrigger}
                    className="inline-flex items-center gap-1.5 font-label text-label-md text-secondary hover:underline disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isTriggering ? "animate-spin" : ""}`} />
                    Re-analyze
                  </button>
                )}
              </div>
              <p className="font-body text-body-md text-on-surface-variant leading-relaxed">
                {isSupabaseConfigured
                  ? structured?.incident_summary || liveAna!.summary
                  : demoAnalysis!.summary}
              </p>

              {structured?.observed_symptoms && structured.observed_symptoms.length > 0 && (
                <div className="pt-2 border-t border-outline-variant/60">
                  <span className="font-label text-label-md text-on-surface-variant block mb-1.5">
                    Observed Symptoms
                  </span>
                  <ul className="list-disc pl-5 text-body-sm text-on-surface flex flex-col gap-1">
                    {structured.observed_symptoms.map((sym, i) => (
                      <li key={i}>{sym}</li>
                    ))}
                  </ul>
                </div>
              )}
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-title text-title-lg text-on-surface">
                  Potential Root Causes (AI Hypotheses — Not Confirmed)
                </h2>
                <DemoBadge label="HYPOTHESIS" tone="warning" />
              </div>
              <div className="flex flex-col gap-3">
                {(isSupabaseConfigured
                  ? structured?.potential_causes ?? liveAna!.potential_causes
                  : demoAnalysis!.potentialCauses
                ).length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No evidence-backed root cause hypotheses were generated.
                  </p>
                ) : (
                  (isSupabaseConfigured
                    ? structured?.potential_causes ?? liveAna!.potential_causes
                    : demoAnalysis!.potentialCauses
                  ).map((cause, idx) => {
                    const rationale =
                      "rationale" in cause && cause.rationale
                        ? cause.rationale
                        : "evidence" in cause
                        ? cause.evidence ?? ""
                        : "";
                    const badgeText =
                      "hypothesis_status" in cause && cause.hypothesis_status === "supported_by_history"
                        ? "Supported by History"
                        : "likelihood" in cause && cause.likelihood
                        ? `AI Hypothesis (${cause.likelihood})`
                        : "relevance" in cause && cause.relevance
                        ? cause.relevance
                        : "AI Hypothesis";
                    const sourceIds = "source_ids" in cause && cause.source_ids ? cause.source_ids : [];
                    return (
                      <div
                        key={idx}
                        className="p-4 rounded bg-surface-container-low/60 border border-outline-variant/80 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h3 className="font-title text-title-md text-on-surface">{cause.title}</h3>
                          <span className="px-2 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container font-label text-label-md">
                            {badgeText}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant">{rationale}</p>
                        {sourceIds.length > 0 && (
                          <div className="flex items-center gap-2 flex-wrap pt-1">
                            <span className="font-label text-label-md text-on-surface-variant">Sources:</span>
                            {sourceIds.map((num) => {
                              const uuid = sourceIdByNumber.get(num.toUpperCase());
                              return uuid ? (
                                <Link
                                  key={num}
                                  href={`/incidents/${uuid}?mode=historical`}
                                  className="inline-flex items-center gap-1 font-mono text-mono-sm px-2 py-0.5 rounded bg-surface-container text-secondary hover:underline"
                                >
                                  {num}
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              ) : (
                                <span
                                  key={num}
                                  className="font-mono text-mono-sm px-2 py-0.5 rounded bg-surface-container text-on-surface"
                                >
                                  {num}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </article>

            {isSupabaseConfigured &&
              structured?.verified_known_resolutions &&
              structured.verified_known_resolutions.length > 0 && (
                <article className="bg-surface-container-lowest border border-success/30 rounded-md p-6 shadow-xs flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="font-title text-title-lg text-on-surface">
                      Confirmed Historical Resolutions
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified Historical Facts
                    </span>
                  </div>
                  <div className="flex flex-col gap-3">
                    {structured.verified_known_resolutions.map((res, idx) => {
                      const uuid = sourceIdByNumber.get(res.incident_number.toUpperCase());
                      return (
                        <div
                          key={idx}
                          className="p-4 rounded bg-success-container/20 border border-success/20 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            {uuid ? (
                              <Link
                                href={`/incidents/${uuid}?mode=historical`}
                                className="inline-flex items-center gap-1 font-mono text-mono-md text-secondary hover:underline"
                              >
                                {res.incident_number}
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                            ) : (
                              <span className="font-mono text-mono-md text-secondary">
                                {res.incident_number}
                              </span>
                            )}
                            <span className="font-label text-label-md text-on-surface-variant">
                              {res.is_workaround ? "Verified Workaround" : "Permanent Verified Fix"}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-on-surface">
                            <strong>Root Cause:</strong> {res.root_cause}
                          </p>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            <strong>Resolution:</strong> {res.resolution_description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </article>
              )}
          </div>

          <aside className="xl:col-span-4 flex flex-col gap-6">
            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <h2 className="font-title text-title-lg text-on-surface">Suggested Classification</h2>
              <dl className="divide-y divide-outline-variant/60 text-body-sm">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-on-surface-variant">Domain</dt>
                  <dd className="font-medium text-on-surface">
                    {isSupabaseConfigured ? liveAna!.classification.domain ?? "IT Ops" : demoAnalysis!.domain}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-on-surface-variant">Failure Mode</dt>
                  <dd className="font-medium text-on-surface">
                    {isSupabaseConfigured ? liveAna!.classification.failure_mode ?? "Degradation" : demoAnalysis!.failureMode}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-on-surface-variant">Evidence Confidence</dt>
                  <dd className="font-label text-secondary capitalize">
                    {isSupabaseConfigured ? liveAna!.confidence_level : "Demo"}
                  </dd>
                </div>
              </dl>
            </article>

            {structured?.risk_warnings && structured.risk_warnings.length > 0 && (
              <article className="bg-error-container/40 border border-error/25 rounded-md p-6 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-on-error-container">
                  <AlertTriangle className="w-5 h-5" />
                  <h2 className="font-title text-title-md">Safety Warnings</h2>
                </div>
                <ul className="list-disc pl-5 font-body text-body-sm text-on-surface flex flex-col gap-1">
                  {structured.risk_warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </article>
            )}

            {structured?.information_gaps && structured.information_gaps.length > 0 && (
              <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 flex flex-col gap-2">
                <h2 className="font-title text-title-md text-on-surface">Information Gaps</h2>
                <ul className="list-disc pl-5 font-body text-body-sm text-on-surface-variant flex flex-col gap-1">
                  {structured.information_gaps.map((gap, i) => (
                    <li key={i}>{gap}</li>
                  ))}
                </ul>
              </article>
            )}

            <article className="bg-warning-container/40 border border-warning/20 rounded-md p-6 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-on-warning-container">
                <ShieldAlert className="w-5 h-5" />
                <h2 className="font-title text-title-md">Uncertainty &amp; Limitations</h2>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
                {isSupabaseConfigured ? liveAna!.limitations : demoAnalysis!.limitationsNote}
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
