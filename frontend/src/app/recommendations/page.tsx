"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ExternalLink, MessageSquare, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge, RecommendationStatusBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  api,
  ApiAIAnalysisBundle,
  ApiIncident,
  ApiRecommendationFeedback,
  FeedbackRating,
} from "@/services/api";
import { RecommendationStatus } from "@/types/resolveai";

const FEEDBACK_OPTIONS: Array<{ value: FeedbackRating; label: string }> = [
  { value: "useful", label: "Useful" },
  { value: "not_useful", label: "Not Useful" },
  { value: "incorrect", label: "Incorrect" },
  { value: "incomplete", label: "Incomplete" },
];

function AIRecommendationsContent() {
  const searchParams = useSearchParams();
  const { currentUser, incidents: demoIncidents, recommendations, updateRecommendationStatus } = useDemo();
  const activeDemo = demoIncidents.filter((i) => !i.isHistoricalOnly);
  const initialId =
    searchParams.get("incidentId") ?? (isSupabaseConfigured ? "" : activeDemo[0]?.id ?? "INC-0042");

  const [selectedId, setSelectedId] = useState(initialId);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [liveIncidents, setLiveIncidents] = useState<ApiIncident[]>([]);
  const [bundle, setBundle] = useState<ApiAIAnalysisBundle | null>(null);

  // Per-recommendation evaluation feedback state
  const [feedbackRating, setFeedbackRating] = useState<Record<string, FeedbackRating>>({});
  const [feedbackComment, setFeedbackComment] = useState<Record<string, string>>({});
  const [feedbackHistory, setFeedbackHistory] = useState<Record<string, ApiRecommendationFeedback[]>>({});
  const [feedbackNotice, setFeedbackNotice] = useState<Record<string, string>>({});
  const [submittingFbId, setSubmittingFbId] = useState<string | null>(null);

  const canFeedback = currentUser.roleTitle !== "Read Only User";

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
        if (b.recommendations.length > 0) {
          const fbPairs = await Promise.all(
            b.recommendations.map(async (r) => {
              const rows = await api.listRecommendationFeedback(r.id).catch(() => []);
              return [r.id, rows] as const;
            })
          );
          setFeedbackHistory(Object.fromEntries(fbPairs));
        }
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

  const handleStatusChange = async (recId: string, status: RecommendationStatus) => {
    if (!canFeedback || updatingId) return;
    if (!isSupabaseConfigured) {
      updateRecommendationStatus(recId, status);
      return;
    }
    setUpdatingId(recId);
    setError(null);
    try {
      await api.updateAIRecommendation(recId, { status });
      await loadLive();
    } catch (err) {
      setError(err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSubmitEvaluation = async (recId: string) => {
    if (!canFeedback || submittingFbId || !isSupabaseConfigured) return;
    const rating = feedbackRating[recId] ?? "useful";
    const comment = (feedbackComment[recId] ?? "").trim();
    setSubmittingFbId(recId);
    setError(null);
    try {
      const res = await api.submitRecommendationFeedback(recId, {
        feedback_type: rating,
        comment,
      });
      setFeedbackComment((prev) => ({ ...prev, [recId]: "" }));
      setFeedbackNotice((prev) => ({
        ...prev,
        [recId]:
          res.evaluation_notice ??
          "Evaluation feedback recorded for quality tracking only (not treated as automatic truth).",
      }));
      const updatedList = await api.listRecommendationFeedback(recId).catch(() => []);
      setFeedbackHistory((prev) => ({ ...prev, [recId]: updatedList }));
    } catch (err) {
      setError(err);
    } finally {
      setSubmittingFbId(null);
    }
  };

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

  const liveRecs = bundle?.recommendations ?? [];
  const demoRecs = recommendations.filter((r) => r.incidentId === selectedId);
  const recs = isSupabaseConfigured ? liveRecs : demoRecs;
  const riskWarnings = bundle?.analysis?.structured_output?.risk_warnings ?? [];
  const limitations = bundle?.analysis?.limitations;

  return (
    <AppShell
      breadcrumbs={[
        { label: "AI Analysis", href: `/ai-analysis?incidentId=${selectedId}` },
        { label: "AI Recommendations" },
      ]}
      topBarRight={
        <Link
          href={`/workspace?incidentId=${selectedId}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary-container"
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
            <DemoBadge
              label={isSupabaseConfigured ? "AI-GENERATED • HUMAN APPROVAL REQUIRED" : "DEMO AI"}
              tone="warning"
            />
          </div>
          <p className="font-body text-body-md text-on-surface-variant max-w-prose">
            ResolveAI never executes operational commands. Evaluation feedback measures AI quality and does not automatically confirm root causes.
          </p>
        </div>

        <select
          aria-label="Select incident for recommendations"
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
      </section>

      {isSupabaseConfigured && riskWarnings.length > 0 && (
        <div className="p-4 rounded-md bg-error-container/40 border border-error/25 flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-on-error-container shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <h2 className="font-title text-title-md text-on-error-container">Safety Warnings</h2>
            <ul className="list-disc pl-5 font-body text-body-sm text-on-surface">
              {riskWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {isSupabaseConfigured && limitations && (
        <div className="p-3.5 rounded-md bg-warning-container/40 border border-warning/20 flex items-start gap-2.5 text-body-sm text-on-surface-variant">
          <ShieldAlert className="w-4 h-4 text-on-warning-container shrink-0 mt-0.5" />
          <p>
            <strong className="text-on-surface">Uncertainty &amp; Limitations:</strong> {limitations}
          </p>
        </div>
      )}

      {isSupabaseConfigured && loading ? (
        <LoadingState label="Loading AI recommendations..." />
      ) : isSupabaseConfigured && error ? (
        <ErrorState error={error} onRetry={loadLive} />
      ) : recs.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-3">
          <h2 className="font-title text-title-lg text-on-surface">No recommendations generated yet</h2>
          <p className="font-body text-body-sm text-on-surface-variant max-w-md">
            Run or wait for the asynchronous AI analysis to complete on this incident.
          </p>
          <Link
            href={`/ai-analysis?incidentId=${selectedId}`}
            className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-lg"
          >
            Go to AI Analysis
          </Link>
        </div>
      ) : (
        <section className="flex flex-col gap-4">
          {recs.map((rec, idx) => {
            const title = "title" in rec ? rec.title : rec.recommendation;
            const evidence = "whySuggested" in rec ? rec.whySuggested : rec.supporting_evidence;
            const citedMatches = Array.from(evidence.matchAll(/\bINC-\d+\b/gi)).map((m) =>
              m[0].toUpperCase()
            );
            const uniqueCited = Array.from(new Set(citedMatches));
            const fbList = feedbackHistory[rec.id] ?? [];

            return (
              <article
                key={rec.id}
                className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4"
              >
                <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
                      AI Step {idx + 1}
                    </span>
                    <h2 className="font-title text-title-lg text-on-surface">{title}</h2>
                  </div>
                  <RecommendationStatusBadge status={rec.status} />
                </header>

                <div className="flex flex-col gap-2">
                  <p className="font-body text-body-sm text-on-surface-variant">
                    <strong className="text-on-surface">Supporting evidence:</strong> {evidence}
                  </p>
                  {uniqueCited.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-label text-label-md text-on-surface-variant">
                        Source records:
                      </span>
                      {uniqueCited.map((num) => {
                        const uuid = sourceIdByNumber.get(num);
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

                {isSupabaseConfigured && canFeedback && (
                  <div className="p-4 rounded bg-surface-container-low/60 border border-outline-variant/60 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface">
                        <MessageSquare className="w-4 h-4 text-secondary" />
                        Human Evaluation Feedback (for AI evaluation only — not automatic truth)
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {FEEDBACK_OPTIONS.map((opt) => {
                        const selected = (feedbackRating[rec.id] ?? "useful") === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setFeedbackRating((prev) => ({ ...prev, [rec.id]: opt.value }))
                            }
                            className={`px-3 py-1 rounded font-label text-label-md border ${
                              selected
                                ? "bg-secondary text-on-secondary border-secondary"
                                : "bg-surface-container-lowest text-on-surface border-outline-variant"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Optional evaluation comment (e.g., why it was incomplete or incorrect)..."
                        value={feedbackComment[rec.id] ?? ""}
                        onChange={(e) =>
                          setFeedbackComment((prev) => ({ ...prev, [rec.id]: e.target.value }))
                        }
                        className="flex-1 rounded border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-body-sm text-on-surface"
                      />
                      <button
                        type="button"
                        disabled={submittingFbId === rec.id}
                        onClick={() => handleSubmitEvaluation(rec.id)}
                        className="px-4 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md disabled:opacity-50"
                      >
                        {submittingFbId === rec.id ? "Saving..." : "Submit Evaluation"}
                      </button>
                    </div>

                    {feedbackNotice[rec.id] && (
                      <p className="font-body text-body-sm text-secondary">{feedbackNotice[rec.id]}</p>
                    )}

                    {fbList.length > 0 && (
                      <div className="pt-2 border-t border-outline-variant/50 flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-on-surface-variant">
                          Recorded Evaluation History ({fbList.length})
                        </span>
                        {fbList.slice(0, 3).map((fb) => (
                          <div key={fb.id} className="text-body-sm text-on-surface-variant flex flex-wrap gap-2">
                            <span className="font-mono text-mono-sm px-1.5 py-0.5 rounded bg-surface-container text-on-surface">
                              {fb.feedback_type}
                            </span>
                            <span>{fb.notes || "No comment"}</span>
                            <span className="font-mono text-mono-sm ml-auto">
                              {new Date(fb.created_at).toLocaleString("en-GB", { timeZone: "UTC" })}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <footer className="pt-3 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-body text-body-sm text-on-surface-variant capitalize">
                    Evidence confidence: {rec.confidence}
                  </span>
                  {canFeedback ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={updatingId === rec.id}
                        onClick={() => handleStatusChange(rec.id, "Accepted")}
                        className="px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === rec.id}
                        onClick={() => handleStatusChange(rec.id, "Completed")}
                        className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant font-label text-label-md disabled:opacity-50"
                      >
                        Mark completed
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === rec.id}
                        onClick={() => handleStatusChange(rec.id, "Rejected")}
                        className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-error font-label text-label-md disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="font-label text-label-md text-on-surface-variant">
                      Read-only role: review only
                    </span>
                  )}
                </footer>
              </article>
            );
          })}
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
