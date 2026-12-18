"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiAnalyticsSummary } from "@/services/api";

function formatMttr(minutes: number | null): string {
  if (minutes === null) return "N/A";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return `${hrs}h ${mins}m`;
}

export default function AnalyticsAndReportsPage() {
  const { incidents: demoIncidents, resolutions: demoResolutions } = useDemo();
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [summary, setSummary] = useState<ApiAnalyticsSummary | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAnalyticsSummary();
      setSummary(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const categories = ["Application", "Database", "Authentication", "Network", "Capacity"] as const;
  const statuses = ["Open", "Investigating", "Pending", "Resolved", "Closed"] as const;

  const total = isSupabaseConfigured
    ? Math.max(1, summary?.total_incidents ?? 0)
    : Math.max(1, demoIncidents.length);

  const categoryCounts = categories.map((cat) => {
    const count = isSupabaseConfigured
      ? summary?.by_category[cat] ?? 0
      : demoIncidents.filter((i) => i.category === cat).length;
    return { category: cat, count, pct: Math.round((count / total) * 100) };
  });

  const statusCounts = statuses.map((st) => {
    const count = isSupabaseConfigured
      ? summary?.by_status[st] ?? 0
      : demoIncidents.filter((i) => i.status === st).length;
    return { status: st, count };
  });

  const recurringGroups = isSupabaseConfigured ? summary?.recurring_groups ?? [] : [];

  return (
    <AppShell
      breadcrumbs={[{ label: "Management" }, { label: "Analytics and Reports" }]}
      topBarRight={<DemoBadge label={isSupabaseConfigured ? "Live Supabase" : "DEMO DATA"} />}
    >
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Operational Performance &amp; Analytics
        </h1>
        <p className="font-body text-body-md text-on-surface-variant">
          {isSupabaseConfigured
            ? "Calculated server-side in FastAPI from persisted incident timestamps and verified resolutions."
            : "Demonstration operational metrics across synthetic banking IT records."}
        </p>
      </section>

      {isSupabaseConfigured && loading ? (
        <LoadingState label="Computing live analytics..." />
      ) : isSupabaseConfigured && error ? (
        <ErrorState error={error} onRetry={loadAnalytics} />
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Total / Open Incidents</span>
              <span className="font-headline text-display-lg text-on-surface tabular-nums">
                {isSupabaseConfigured ? summary?.total_incidents ?? 0 : demoIncidents.length}
                <span className="text-title-lg text-on-surface-variant font-normal">
                  {" "}
                  / {isSupabaseConfigured ? summary?.open_incidents ?? 0 : demoIncidents.filter((i) => i.status !== "Resolved").length} open
                </span>
              </span>
              <span className="font-body text-body-sm text-warning">
                {isSupabaseConfigured
                  ? `${summary?.critical_open_incidents ?? 0} critical open`
                  : "Active triage queue"}
              </span>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">
                Mean Time to Resolve (MTTR)
              </span>
              <span className="font-headline text-display-lg text-on-surface tabular-nums">
                {isSupabaseConfigured ? formatMttr(summary?.mttr_minutes ?? null) : "1h 42m (Demo)"}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {isSupabaseConfigured
                  ? `Computed from ${summary?.mttr_sample_size ?? 0} resolved timestamps`
                  : "Demo baseline"}
              </span>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Resolved / Closed</span>
              <span className="font-headline text-display-lg text-on-surface tabular-nums">
                {isSupabaseConfigured
                  ? summary?.resolved_incidents ?? 0
                  : demoIncidents.filter((i) => i.status === "Resolved").length}
              </span>
              <span className="font-body text-body-sm text-success">Completed lifecycle</span>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Verified Resolutions</span>
              <span className="font-headline text-display-lg text-on-surface tabular-nums">
                {isSupabaseConfigured
                  ? summary?.verified_resolutions ?? 0
                  : demoResolutions.filter((r) => r.isVerified).length}
              </span>
              <span className="font-body text-body-sm text-secondary">Trusted Knowledge Base</span>
            </article>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
              <header className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">Volume by Category</h2>
                <Link href="/incidents" className="font-label text-label-md text-secondary hover:underline">
                  Filter queue
                </Link>
              </header>
              <div className="flex flex-col gap-3">
                {categoryCounts.map((item, idx) => {
                  const barColors = ["bg-secondary", "bg-primary", "bg-info", "bg-warning", "bg-outline"];
                  return (
                    <Link key={item.category} href={`/incidents?category=${item.category}`} className="flex flex-col gap-1 group">
                      <div className="flex justify-between text-body-sm">
                        <span className="group-hover:text-secondary">{item.category}</span>
                        <span className="font-mono tabular-nums">{item.pct}% ({item.count})</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-surface-container">
                        <div className={`h-2.5 rounded-full ${barColors[idx % barColors.length]}`} style={{ width: `${Math.max(item.pct, 4)}%` }} />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
              <header className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">Volume by Status &amp; Recurring</h2>
                <span className="font-label text-label-md text-secondary">Deterministic</span>
              </header>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {statusCounts.map((s) => (
                  <div key={s.status} className="p-2.5 rounded bg-surface-container-low border border-outline-variant/60 text-center">
                    <span className="font-mono text-title-md text-on-surface block tabular-nums">{s.count}</span>
                    <span className="font-label text-label-sm text-on-surface-variant">{s.status}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-outline-variant/60 flex flex-col gap-2">
                <h3 className="font-label text-label-md text-on-surface">
                  Recurring Incidents (≥ 2 on same CI &amp; Category)
                </h3>
                {recurringGroups.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No recurring CI + category pairs (≥ 2 incidents) detected yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-outline-variant/60 text-body-sm">
                    {recurringGroups.map((g) => (
                      <li key={`${g.configuration_item_id}-${g.category}`} className="py-2 flex justify-between gap-2">
                        <span>
                          <strong>{g.configuration_item_name}</strong> • {g.category}
                        </span>
                        <span className="font-mono text-warning tabular-nums">{g.incident_count}x</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          </section>
        </>
      )}
    </AppShell>
  );
}
