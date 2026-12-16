"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

export default function AnalyticsAndReportsPage() {
  const { incidents, recommendations } = useDemo();
  const [period, setPeriod] = useState<"30d" | "90d">("30d");

  const categories = ["Application", "Database", "Authentication", "Network", "Capacity"] as const;
  const total = Math.max(1, incidents.length);
  const categoryCounts = categories.map((cat) => {
    const count = incidents.filter((i) => i.category === cat).length;
    return {
      category: cat,
      count,
      pct: Math.round((count / total) * 100),
    };
  });

  const acceptedOrDone = recommendations.filter(
    (r) => r.status === "Accepted" || r.status === "Completed"
  ).length;
  const acceptanceRate =
    recommendations.length > 0
      ? ((acceptedOrDone / recommendations.length) * 100).toFixed(1)
      : "76.2";

  const weeklyTrend =
    period === "30d"
      ? [
          { label: "Wk 1", mins: 128, height: "82%", highlight: false },
          { label: "Wk 2", mins: 116, height: "72%", highlight: false },
          { label: "Wk 3", mins: 108, height: "64%", highlight: false },
          { label: "Wk 4", mins: 102, height: "58%", highlight: true },
        ]
      : [
          { label: "Oct", mins: 146, height: "90%", highlight: false },
          { label: "Nov", mins: 124, height: "74%", highlight: false },
          { label: "Dec W1", mins: 110, height: "64%", highlight: false },
          { label: "Dec W2", mins: 102, height: "58%", highlight: true },
        ];

  return (
    <AppShell
      breadcrumbs={[{ label: "Management" }, { label: "Analytics and Reports" }]}
      topBarRight={
        <div className="flex items-center gap-2.5">
          <select
            aria-label="Report period"
            value={period}
            onChange={(e) => setPeriod(e.target.value as "30d" | "90d")}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          >
            <option value="30d">Last 30 days (Demo)</option>
            <option value="90d">Last 90 days (Demo)</option>
          </select>
          <DemoBadge label="DEMO DATA" />
        </div>
      }
    >
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Operational Performance &amp; AI Impact
        </h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Sample metrics illustrating MTTR trends, recommendation acceptance, and category
          distribution across synthetic records.
        </p>
      </section>

      {/* Summary Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
        <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">
            {period === "30d" ? "30-Day MTTR (Demo)" : "90-Day MTTR (Demo)"}
          </span>
          <span className="font-headline text-display-lg text-on-surface tabular-nums">
            {period === "30d" ? "1h 42m" : "1h 58m"}
          </span>
          <span className="font-body text-body-sm text-success">-14% vs prior period</span>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">
            First-Time Resolution
          </span>
          <span className="font-headline text-display-lg text-on-surface tabular-nums">84.6%</span>
          <span className="font-body text-body-sm text-on-surface-variant">Target SLA: 80.0%</span>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">
            Recommendation Acceptance
          </span>
          <span className="font-headline text-display-lg text-on-surface tabular-nums">
            {acceptanceRate}%
          </span>
          <span className="font-body text-body-sm text-secondary">
            {acceptedOrDone} of {recommendations.length} demo steps accepted/completed
          </span>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">
            Total Demo Records
          </span>
          <span className="font-headline text-display-lg text-on-surface tabular-nums">
            {incidents.length}
          </span>
          <span className="font-body text-body-sm text-warning">
            {incidents.filter((i) => i.severity === "Critical").length} critical incidents tracked
          </span>
        </article>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Breakdown */}
        <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-title text-title-lg text-on-surface">
              Incidents by Category (Demo)
            </h2>
            <Link href="/incidents" className="font-label text-label-md text-secondary hover:underline">
              Filter queue
            </Link>
          </header>

          <div className="flex flex-col gap-3">
            {categoryCounts.map((item, idx) => {
              const barColors = [
                "bg-secondary",
                "bg-primary",
                "bg-info",
                "bg-warning",
                "bg-outline",
              ];
              return (
                <Link
                  key={item.category}
                  href={`/incidents?category=${item.category}`}
                  className="flex flex-col gap-1 group"
                >
                  <div className="flex justify-between text-body-sm">
                    <span className="group-hover:text-secondary transition-colors">
                      {item.category}
                    </span>
                    <span className="font-mono tabular-nums">
                      {item.pct}% ({item.count})
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-surface-container">
                    <div
                      className={`h-2.5 rounded-full ${barColors[idx % barColors.length]}`}
                      style={{ width: `${Math.max(item.pct, 4)}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </article>

        {/* MTTR Weekly Trend */}
        <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-title text-title-lg text-on-surface">
              MTTR Trend (Minutes • Demo)
            </h2>
            <span className="font-label text-label-md text-success">Improving</span>
          </header>

          <div className="grid grid-cols-4 gap-4 items-end h-44 pt-4 border-b border-outline-variant/80">
            {weeklyTrend.map((bar) => (
              <div key={bar.label} className="flex flex-col items-center gap-1 h-full justify-end">
                <span
                  className={`font-mono text-mono-md tabular-nums ${
                    bar.highlight ? "text-secondary" : "text-on-surface-variant"
                  }`}
                >
                  {bar.mins}m
                </span>
                <div
                  className={`w-full max-w-[48px] rounded-t ${
                    bar.highlight ? "bg-secondary" : "bg-primary/80"
                  }`}
                  style={{ height: bar.height }}
                />
                <span
                  className={`font-label text-label-md ${
                    bar.highlight ? "text-on-surface" : "text-on-surface-variant"
                  }`}
                >
                  {bar.label}
                </span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </AppShell>
  );
}
