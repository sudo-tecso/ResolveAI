"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, ExternalLink, Info } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiIncident, ApiSimilarIncident } from "@/services/api";

function SimilarIncidentsContent() {
  const searchParams = useSearchParams();
  const { incidents: demoIncidents, resolutions: demoResolutions } = useDemo();
  const activeDemo = demoIncidents.filter((i) => !i.isHistoricalOnly);
  const initialId =
    searchParams.get("incidentId") ?? (isSupabaseConfigured ? "" : activeDemo[0]?.id ?? "INC-0042");

  const [selectedId, setSelectedId] = useState(initialId);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [liveIncidents, setLiveIncidents] = useState<ApiIncident[]>([]);
  const [liveMatches, setLiveMatches] = useState<ApiSimilarIncident[]>([]);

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
        const matches = await api.getSimilarIncidents(targetId, verifiedOnly);
        setLiveMatches(matches);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [selectedId, verifiedOnly]);

  useEffect(() => {
    void loadLive();
  }, [loadLive]);

  const demoTarget = !isSupabaseConfigured
    ? demoIncidents.find((i) => i.id === selectedId) ?? activeDemo[0]
    : null;

  return (
    <AppShell
      breadcrumbs={[
        { label: "AI Analysis", href: `/ai-analysis?incidentId=${selectedId}` },
        { label: "Similar Historical Incidents" },
      ]}
      topBarRight={
        <DemoBadge
          label={isSupabaseConfigured ? "pgvector Semantic Retrieval" : "DEMO DATA"}
          tone={isSupabaseConfigured ? "secondary" : "warning"}
        />
      }
    >
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Similar Historical Incidents
          </h1>
          <p className="font-body text-body-md text-on-surface-variant max-w-prose">
            Semantic similarity is a ranking signal only—not root-cause probability or confidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isSupabaseConfigured && (
            <label className="inline-flex items-center gap-2 text-body-sm text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="rounded border-outline-variant"
              />
              <span>Verified resolutions only</span>
            </label>
          )}
          <select
            aria-label="Select incident for historical comparison"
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
        </div>
      </section>

      <div className="p-3.5 rounded-md bg-surface-container-low border border-outline-variant/80 flex items-start gap-2.5 text-body-sm text-on-surface-variant">
        <Info className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
        <p>
          Only matches badged <strong className="text-on-surface">Verified Historical Resolution</strong>{" "}
          are confirmed solutions. Unverified matches are shown for diagnostic context only.
        </p>
      </div>

      {isSupabaseConfigured && loading ? (
        <LoadingState label="Searching Supabase pgvector for similar historical incidents..." />
      ) : isSupabaseConfigured && error ? (
        <ErrorState error={error} onRetry={loadLive} />
      ) : isSupabaseConfigured ? (
        liveMatches.length === 0 ? (
          <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-2">
            <h2 className="font-title text-title-lg text-on-surface">
              No similar historical incidents found
            </h2>
            <p className="font-body text-body-md text-on-surface-variant max-w-md">
              {verifiedOnly
                ? "No verified historical resolutions matched the similarity threshold. Try unchecking 'Verified resolutions only' or import verified incidents."
                : "Import historical incidents or resolve and verify incidents to populate semantic search."}
            </p>
          </div>
        ) : (
          <section className="flex flex-col gap-4">
            {liveMatches.map((m) => (
              <article
                key={m.incident_id}
                className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4"
              >
                <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <Link
                      href={`/incidents/${m.incident_id}?mode=historical`}
                      className="inline-flex items-center gap-1 font-mono text-mono-md text-secondary hover:underline"
                    >
                      {m.incident_number}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                    <h2 className="font-title text-title-lg text-on-surface">{m.title}</h2>
                    {m.is_verified ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified Historical Resolution
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Unverified (Not Confirmed)
                      </span>
                    )}
                    {m.is_workaround && (
                      <span className="px-2 py-0.5 rounded-sm bg-surface-container text-on-surface-variant font-label text-label-md">
                        Workaround
                      </span>
                    )}
                  </div>
                  <span
                    title={m.ranking_note ?? "Semantic cosine similarity ranking signal (not probability)"}
                    className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-mono text-mono-sm tabular-nums"
                  >
                    Similarity rank: {m.similarity_score.toFixed(2)}
                  </span>
                </header>

                {m.safe_excerpt && (
                  <p className="font-body text-body-sm text-on-surface-variant bg-surface-container-low/60 p-3 rounded border border-outline-variant/60">
                    {m.safe_excerpt}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-body-sm">
                  <div>
                    <span className="font-label text-label-md text-on-surface-variant block mb-1">
                      {m.is_verified ? "Confirmed root cause" : "Reported / unverified cause"}
                    </span>
                    <p className="text-on-surface">{m.root_cause ?? "Not recorded"}</p>
                  </div>
                  <div>
                    <span className="font-label text-label-md text-on-surface-variant block mb-1">
                      {m.is_verified ? "Verified resolution" : "Unverified resolution notes"}
                    </span>
                    <p className="text-on-surface">{m.resolution_description ?? "Not recorded"}</p>
                  </div>
                </div>

                <footer className="pt-3 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-body text-body-sm text-on-surface-variant">
                    System: {m.affected_system} • Category: {m.category}
                  </span>
                  <Link
                    href={`/incidents/${m.incident_id}?mode=historical`}
                    className="inline-flex items-center gap-1 font-label text-label-lg text-secondary hover:underline"
                  >
                    <span>Open historical record (read-only)</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </footer>
              </article>
            ))}
          </section>
        )
      ) : (
        <section className="flex flex-col gap-4">
          {(demoTarget?.similarMatches ?? []).map((match) => {
            const hist = demoIncidents.find((i) => i.id === match.incidentId);
            const res = demoResolutions.find((r) => r.incidentId === match.incidentId);
            return (
              <article
                key={match.incidentId}
                className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4"
              >
                <header className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-mono-md text-secondary">{match.incidentId}</span>
                    <h2 className="font-title text-title-lg text-on-surface">{hist?.title}</h2>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-mono text-mono-sm">
                    Similarity rank: {(match.similarityScore / 100).toFixed(2)} (Demo)
                  </span>
                </header>
                <p className="font-body text-body-sm text-on-surface-variant">{res?.resolutionDescription}</p>
              </article>
            );
          })}
        </section>
      )}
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
