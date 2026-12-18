"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ExternalLink, GitMerge, Plus, Sparkles, XCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiIncident, ApiIncidentRelationship } from "@/services/api";

function IncidentCorrelationContent() {
  const searchParams = useSearchParams();
  const initialIncidentId = searchParams.get("incidentId") ?? "";

  const { currentUser, clusters, incidents: demoIncidents, updateClusterStatus } = useDemo();
  const canEdit = currentUser.roleTitle !== "Read Only User";

  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [liveIncidents, setLiveIncidents] = useState<ApiIncident[]>([]);
  const [relationships, setRelationships] = useState<ApiIncidentRelationship[]>([]);

  // Manual link form state
  const [primaryId, setPrimaryId] = useState(initialIncidentId);
  const [relatedId, setRelatedId] = useState("");
  const [rationale, setRationale] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadLive = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    setError(null);
    try {
      const [incList, rels] = await Promise.all([
        api.listIncidents({ page: 1, page_size: 50 }),
        api.listCorrelations(
          statusFilter !== "all" ? { verification_status: statusFilter } : undefined
        ),
      ]);
      setLiveIncidents(incList.items);
      setRelationships(rels);
      if (!primaryId && incList.items[0]?.id) {
        setPrimaryId(incList.items[0].id);
      }
      if (!relatedId && incList.items[1]?.id) {
        setRelatedId(incList.items[1].id);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [primaryId, relatedId, statusFilter]);

  useEffect(() => {
    void loadLive();
  }, [loadLive]);

  const handleCreateCorrelation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || submitting || !isSupabaseConfigured) return;
    if (!primaryId || !relatedId || primaryId === relatedId) {
      setActionMsg("Select two distinct incidents (self-links are not permitted).");
      return;
    }
    if (rationale.trim().length < 3) {
      setActionMsg("Provide a rationale explaining why these incidents may be related.");
      return;
    }
    setSubmitting(true);
    setActionMsg(null);
    try {
      await api.createCorrelation({
        incident_id: primaryId,
        related_incident_id: relatedId,
        rationale: rationale.trim(),
      });
      setRationale("");
      setActionMsg("Suggested correlation created and queued for human review.");
      await loadLive();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to create correlation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSuggestFromAI = async () => {
    if (!canEdit || !primaryId || submitting || !isSupabaseConfigured) return;
    setSubmitting(true);
    setActionMsg(null);
    try {
      const suggested = await api.suggestCorrelations(primaryId);
      setActionMsg(
        suggested.length > 0
          ? `Suggested ${suggested.length} candidate correlation(s) for human review.`
          : "No new unlinked correlation candidates found."
      );
      await loadLive();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to suggest correlations.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (
    relId: string,
    verification_status: "confirmed" | "rejected"
  ) => {
    if (!canEdit || submitting || !isSupabaseConfigured) return;
    setSubmitting(true);
    setActionMsg(null);
    try {
      await api.reviewCorrelation(relId, { verification_status });
      await loadLive();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to update correlation status.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      breadcrumbs={[{ label: "Intelligence" }, { label: "Incident Correlation" }]}
      topBarRight={
        <DemoBadge
          label={isSupabaseConfigured ? "HUMAN-SUPERVISED CORRELATION" : "DEMO CORRELATION"}
          tone={isSupabaseConfigured ? "secondary" : "warning"}
        />
      }
    >
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-on-surface">Incident Correlation</h1>
          <p className="font-body text-body-md text-on-surface-variant max-w-prose">
            Suggested, confirmed, and rejected relationships between incidents. Correlations are hypotheses until confirmed by an engineer.
          </p>
        </div>

        {isSupabaseConfigured && (
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter correlation status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
            >
              <option value="all">All statuses</option>
              <option value="suggested">Suggested</option>
              <option value="confirmed">Confirmed</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        )}
      </section>

      {isSupabaseConfigured && canEdit && (
        <form
          onSubmit={handleCreateCorrelation}
          className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-5 shadow-xs flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-secondary" />
              Link or Suggest Related Incidents
            </h2>
            <button
              type="button"
              disabled={submitting || !primaryId}
              onClick={handleSuggestFromAI}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-secondary" />
              Suggest via pgvector
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Primary Incident</span>
              <select
                value={primaryId}
                onChange={(e) => setPrimaryId(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface"
              >
                {liveIncidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.incident_number} — {inc.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Related Incident</span>
              <select
                value={relatedId}
                onChange={(e) => setRelatedId(e.target.value)}
                className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface"
              >
                {liveIncidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.incident_number} — {inc.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Rationale (shared symptom, CI dependency, or error signature)..."
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              className="flex-1 rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary-container disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Suggest Link
            </button>
          </div>

          {actionMsg && (
            <p className="font-body text-body-sm text-secondary">{actionMsg}</p>
          )}
        </form>
      )}

      {isSupabaseConfigured ? (
        loading ? (
          <LoadingState label="Loading incident correlations..." />
        ) : error ? (
          <ErrorState error={error} onRetry={loadLive} />
        ) : relationships.length === 0 ? (
          <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center">
            <h2 className="font-title text-title-lg text-on-surface">No incident relationships recorded</h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Use &ldquo;Suggest via pgvector&rdquo; or manually link two distinct incidents above.
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {relationships.map((rel) => (
              <article
                key={rel.id}
                className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-3">
                  <header className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/incidents/${rel.incident_id}`}
                        className="inline-flex items-center gap-1 font-mono text-mono-md text-secondary hover:underline"
                      >
                        {rel.incident?.incident_number ?? rel.incident_id}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                      <span className="text-on-surface-variant">↔</span>
                      <Link
                        href={`/incidents/${rel.related_incident_id}`}
                        className="inline-flex items-center gap-1 font-mono text-mono-md text-secondary hover:underline"
                      >
                        {rel.related_incident?.incident_number ?? rel.related_incident_id}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-sm font-label text-label-md capitalize shrink-0 ${
                        rel.verification_status === "confirmed"
                          ? "bg-success-container text-on-success-container"
                          : rel.verification_status === "rejected"
                          ? "bg-error-container text-on-error-container"
                          : "bg-warning-container text-on-warning-container"
                      }`}
                    >
                      {rel.verification_status}
                    </span>
                  </header>

                  <div className="text-body-sm text-on-surface flex flex-col gap-1">
                    <p>{rel.incident?.title}</p>
                    <p className="text-on-surface-variant">Related to: {rel.related_incident?.title}</p>
                  </div>

                  <p className="font-body text-body-sm text-on-surface-variant bg-surface-container-low/60 p-3 rounded border border-outline-variant/60">
                    <strong className="text-on-surface">Rationale:</strong>{" "}
                    {rel.rationale || "No rationale provided."}
                  </p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-mono-sm font-mono text-on-surface-variant">
                    <span>Created: {new Date(rel.created_at).toLocaleString("en-GB", { timeZone: "UTC" })}</span>
                    {rel.reviewed_at && (
                      <span>
                        Reviewed: {new Date(rel.reviewed_at).toLocaleString("en-GB", { timeZone: "UTC" })}
                      </span>
                    )}
                    {rel.similarity_score > 0 && (
                      <span>Similarity rank: {rel.similarity_score.toFixed(2)}</span>
                    )}
                  </div>
                </div>

                <footer className="pt-3 border-t border-outline-variant/60 flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {rel.verification_status === "suggested"
                      ? "Awaiting human review"
                      : `Status: ${rel.verification_status}`}
                  </span>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submitting || rel.verification_status === "confirmed"}
                        onClick={() => handleReview(rel.id, "confirmed")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirm
                      </button>
                      <button
                        type="button"
                        disabled={submitting || rel.verification_status === "rejected"}
                        onClick={() => handleReview(rel.id, "rejected")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-error font-label text-label-md disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </footer>
              </article>
            ))}
          </section>
        )
      ) : (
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
                <div className="flex flex-wrap gap-2">
                  {cluster.relatedIncidentIds.map((incId) => {
                    const inc = demoIncidents.find((i) => i.id === incId);
                    return (
                      <Link
                        key={incId}
                        href={`/incidents/${incId}`}
                        className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant font-mono text-mono-md text-secondary"
                      >
                        {incId} • {inc?.affectedSystemName ?? "View"}
                      </Link>
                    );
                  })}
                </div>
              </div>
              <footer className="pt-3 border-t border-outline-variant/60 flex items-center justify-between gap-2 flex-wrap">
                <span className="font-body text-body-sm text-on-surface-variant">Human verification required</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateClusterStatus(cluster.id, "Validated")}
                    className="px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => updateClusterStatus(cluster.id, "Dismissed")}
                    className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-error font-label text-label-md"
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

export default function IncidentCorrelationPage() {
  return (
    <Suspense fallback={<div className="p-8 font-body text-body-md text-on-surface-variant">Loading correlations...</div>}>
      <IncidentCorrelationContent />
    </Suspense>
  );
}
