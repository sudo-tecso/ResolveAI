"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  Clock,
  PlusCircle,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge, SeverityBadge, StatusBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

export default function DashboardPage() {
  const router = useRouter();
  const { incidents, analyses, auditLogs, resolutions } = useDemo();
  const [activeTab, setActiveTab] = useState<"all" | "critical" | "investigating">("all");

  const activeIncidents = incidents.filter((inc) => !inc.isHistoricalOnly);
  const openCount = activeIncidents.filter((inc) => inc.status !== "Resolved").length;
  const criticalCount = activeIncidents.filter(
    (inc) => inc.severity === "Critical" && inc.status !== "Resolved"
  ).length;
  const investigatingCount = activeIncidents.filter(
    (inc) => inc.status === "Investigating"
  ).length;
  const resolvedCount = incidents.filter((inc) => inc.status === "Resolved").length;

  const filteredRows = activeIncidents.filter((inc) => {
    if (activeTab === "critical") return inc.severity === "Critical";
    if (activeTab === "investigating") return inc.status === "Investigating";
    return true;
  });

  return (
    <AppShell breadcrumbs={[{ label: "Overview" }, { label: "Dashboard" }]}>
      {/* Page Header */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-headline text-headline-lg text-on-surface">
              Operations Dashboard
            </h1>
            <DemoBadge label="Demo data" />
          </div>
          <p className="font-body text-body-md text-on-surface-variant max-w-prose">
            Live operational posture, historical incident intelligence, and active banking
            infrastructure investigations.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Link
            href="/incidents"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[38px] rounded bg-surface-container-lowest text-on-surface border border-outline-variant shadow-xs hover:bg-surface-container-low font-label text-label-lg transition-colors"
          >
            View all incidents
          </Link>
          <Link
            href="/incidents/new"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[38px] rounded bg-secondary text-on-secondary shadow-xs hover:bg-primary-container font-label text-label-lg transition-colors"
          >
            <PlusCircle className="w-[18px] h-[18px]" />
            Report new incident
          </Link>
        </div>
      </section>

      {/* KPI Summary Grid */}
      <section
        aria-label="Key operational metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch"
      >
        <article className="h-full bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 card-shadow flex flex-col justify-between gap-3">
          <header className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="font-label text-label-md text-on-surface-variant">Open incidents</h2>
              <p className="font-headline text-display-lg text-on-surface tabular-nums">
                {openCount}
              </p>
            </div>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-error-container text-on-error-container">
              <AlertTriangle className="w-5 h-5" />
            </span>
          </header>
          <p className="font-body text-body-sm text-error">
            {criticalCount} critical • {investigatingCount} investigating • {resolvedCount} resolved
          </p>
        </article>

        <article className="h-full bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 card-shadow flex flex-col justify-between gap-3">
          <header className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="font-label text-label-md text-on-surface-variant">
                Mean time to resolve (Demo)
              </h2>
              <p className="font-headline text-display-lg text-on-surface tabular-nums">1h 42m</p>
            </div>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-secondary-container text-on-secondary-container">
              <Clock className="w-5 h-5" />
            </span>
          </header>
          <p className="font-body text-body-sm text-success">14% faster than 30-day baseline</p>
        </article>

        <article className="h-full bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 card-shadow flex flex-col justify-between gap-3">
          <header className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="font-label text-label-md text-on-surface-variant">
                Verified resolutions
              </h2>
              <p className="font-headline text-display-lg text-on-surface tabular-nums">
                {resolutions.filter((r) => r.isVerified).length}
              </p>
            </div>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-success-container text-on-success-container">
              <ShieldCheck className="w-5 h-5" />
            </span>
          </header>
          <p className="font-body text-body-sm text-on-surface-variant">
            84.6% first-time resolution (Demo)
          </p>
        </article>

        <article className="h-full bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 card-shadow flex flex-col justify-between gap-3">
          <header className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="font-label text-label-md text-on-surface-variant">
                AI analyses today
              </h2>
              <p className="font-headline text-display-lg text-on-surface tabular-nums">
                {analyses.length}
              </p>
            </div>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-info-container text-on-info-container">
              <BrainCircuit className="w-5 h-5" />
            </span>
          </header>
          <p className="font-body text-body-sm text-on-surface-variant">
            Simulated similarity matching (Demo)
          </p>
        </article>
      </section>

      {/* Quick Actions Row */}
      <section
        aria-label="Quick actions"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {[
          {
            href: "/incidents/new",
            title: "Report New Incident",
            desc: "Log an IT issue and trigger demo analysis",
          },
          {
            href: "/ai-analysis?incidentId=INC-0042",
            title: "AI Incident Analysis",
            desc: "Inspect root causes & similar cases",
          },
          {
            href: "/correlation",
            title: "Incident Correlation",
            desc: "Review suspected shared-cause clusters",
          },
          {
            href: "/analytics",
            title: "Analytics & Reports",
            desc: "MTTR trends and resolution metrics",
          },
        ].map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="group bg-surface-container-lowest border border-outline-variant/80 rounded-md p-4 shadow-xs hover:border-secondary/60 hover:bg-surface-container-low/40 transition-colors flex items-center justify-between gap-3"
          >
            <div className="flex flex-col gap-0.5">
              <h3 className="font-title text-title-md text-on-surface group-hover:text-secondary transition-colors">
                {action.title}
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">{action.desc}</p>
            </div>
            <ArrowRight className="w-5 h-5 text-on-surface-variant group-hover:text-secondary shrink-0 transition-colors" />
          </Link>
        ))}
      </section>

      {/* Visual Telemetry Row: 7-Day Volume & MTTR Chart + Severity Donut */}
      {(() => {
        const openList = activeIncidents.filter((inc) => inc.status !== "Resolved");
        const critOpen = openList.filter((inc) => inc.severity === "Critical").length;
        const highOpen = openList.filter((inc) => inc.severity === "High").length;
        const medLowOpen = openList.filter(
          (inc) => inc.severity === "Medium" || inc.severity === "Low"
        ).length;
        const totalOpen = Math.max(1, openList.length);
        const circ = 2 * Math.PI * 44; // ~276.46
        const critLen = (critOpen / totalOpen) * circ;
        const highLen = (highOpen / totalOpen) * circ;
        const medLowLen = (medLowOpen / totalOpen) * circ;

        return (
          <section
            aria-label="Operational telemetry charts"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
          >
            <article className="lg:col-span-8 bg-surface-container-lowest border border-outline-variant/80 rounded-lg p-6 card-shadow flex flex-col justify-between gap-4 hover:border-secondary/40 transition-colors">
              <header className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-title text-title-lg text-on-surface">
                    7-Day Incident Volume &amp; MTTR Trend
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Daily reported incidents vs. average resolution time (Demo data)
                  </p>
                </div>
                <div className="flex items-center gap-4 text-label-md font-label">
                  <span className="inline-flex items-center gap-1.5 text-secondary">
                    <span className="w-2.5 h-2.5 rounded-full bg-secondary" />
                    Volume
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-primary">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                    MTTR (min)
                  </span>
                </div>
              </header>
              <div className="w-full pt-2">
                <svg
                  viewBox="0 0 640 170"
                  className="w-full h-44 overflow-visible"
                  role="img"
                  aria-label="7-day incident volume and MTTR trend chart"
                >
                  <defs>
                    <linearGradient id="dashAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="currentColor" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <g
                    className="text-outline-variant/60"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  >
                    <line x1="32" y1="20" x2="620" y2="20" />
                    <line x1="32" y1="60" x2="620" y2="60" />
                    <line x1="32" y1="100" x2="620" y2="100" />
                    <line x1="32" y1="140" x2="620" y2="140" />
                  </g>
                  <g className="text-on-surface-variant font-mono text-[11px]" fill="currentColor">
                    <text x="0" y="24">24</text>
                    <text x="0" y="64">16</text>
                    <text x="0" y="104">8</text>
                    <text x="0" y="144">0</text>
                  </g>
                  <path
                    d="M56 85 L146 65 L236 92 L326 48 L416 74 L506 58 L596 42 L596 140 L56 140 Z"
                    className="text-secondary"
                    fill="url(#dashAreaGrad)"
                  />
                  <path
                    d="M56 85 L146 65 L236 92 L326 48 L416 74 L506 58 L596 42"
                    fill="none"
                    className="text-secondary"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M56 50 L146 58 L236 68 L326 75 L416 82 L506 90 L596 96"
                    fill="none"
                    className="text-primary"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    strokeLinecap="round"
                  />
                  <g className="text-secondary" fill="currentColor">
                    <circle cx="56" cy="85" r="4" />
                    <circle cx="146" cy="65" r="4" />
                    <circle cx="236" cy="92" r="4" />
                    <circle cx="326" cy="48" r="4" />
                    <circle cx="416" cy="74" r="4" />
                    <circle cx="506" cy="58" r="4" />
                    <circle cx="596" cy="42" r="4" />
                  </g>
                  <g
                    className="text-on-surface-variant font-label text-[11px]"
                    fill="currentColor"
                    textAnchor="middle"
                  >
                    <text x="56" y="162">10 Dec</text>
                    <text x="146" y="162">11 Dec</text>
                    <text x="236" y="162">12 Dec</text>
                    <text x="326" y="162">13 Dec</text>
                    <text x="416" y="162">14 Dec</text>
                    <text x="506" y="162">15 Dec</text>
                    <text x="596" y="162">16 Dec</text>
                  </g>
                </svg>
              </div>
            </article>

            <article className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant/80 rounded-lg p-6 card-shadow flex flex-col justify-between gap-4 hover:border-secondary/40 transition-colors">
              <header className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-on-surface">Open Severity Mix</h2>
                <span className="font-label text-label-md text-secondary">
                  {openList.length} Active
                </span>
              </header>
              <div className="flex items-center justify-center gap-6 py-2">
                <svg
                  viewBox="0 0 120 120"
                  className="w-32 h-32 shrink-0"
                  role="img"
                  aria-label="Open incident severity breakdown donut"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    className="text-surface-container"
                    stroke="currentColor"
                    strokeWidth="14"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    className="text-error"
                    stroke="currentColor"
                    strokeWidth="14"
                    strokeDasharray={`${critLen} ${circ - critLen}`}
                    strokeDashoffset="0"
                    transform="rotate(-90 60 60)"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    className="text-warning"
                    stroke="currentColor"
                    strokeWidth="14"
                    strokeDasharray={`${highLen} ${circ - highLen}`}
                    strokeDashoffset={-critLen}
                    transform="rotate(-90 60 60)"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    className="text-secondary"
                    stroke="currentColor"
                    strokeWidth="14"
                    strokeDasharray={`${medLowLen} ${circ - medLowLen}`}
                    strokeDashoffset={-(critLen + highLen)}
                    transform="rotate(-90 60 60)"
                  />
                  <text
                    x="60"
                    y="57"
                    textAnchor="middle"
                    className="fill-on-surface font-headline text-[20px] font-semibold"
                  >
                    {openList.length}
                  </text>
                  <text
                    x="60"
                    y="73"
                    textAnchor="middle"
                    className="fill-on-surface-variant font-label text-[10px]"
                  >
                    OPEN
                  </text>
                </svg>
                <ul className="flex flex-col gap-2 text-body-sm flex-1 max-w-[140px]">
                  <li className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-error shrink-0" />
                    <span className="text-on-surface">Critical</span>
                    <span className="font-mono text-on-surface-variant ml-auto tabular-nums">
                      {critOpen}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-warning shrink-0" />
                    <span className="text-on-surface">High</span>
                    <span className="font-mono text-on-surface-variant ml-auto tabular-nums">
                      {highOpen}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-secondary shrink-0" />
                    <span className="text-on-surface">Med / Low</span>
                    <span className="font-mono text-on-surface-variant ml-auto tabular-nums">
                      {medLowOpen}
                    </span>
                  </li>
                </ul>
              </div>
            </article>
          </section>
        );
      })()}

      {/* Main Asymmetric Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Active & Critical Incidents Table */}
        <section className="xl:col-span-8 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">
              Active &amp; Critical Incidents
            </h2>
            <div
              role="tablist"
              aria-label="Filter dashboard incidents"
              className="inline-flex items-center p-1 rounded bg-surface-container-low border border-outline-variant/60 gap-1"
            >
              {(
                [
                  { key: "all", label: "All active" },
                  { key: "critical", label: "Critical" },
                  { key: "investigating", label: "Investigating" },
                ] as const
              ).map((tab) => {
                const selected = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.key)}
                    className={`px-3 py-1 rounded-sm font-label text-label-md transition-colors ${
                      selected
                        ? "bg-surface-container-lowest text-on-surface shadow-xs"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant/80 rounded-md shadow-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/80 bg-surface-container-low/60">
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Incident
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Affected system
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Severity
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Assignee
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {filteredRows.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => router.push(`/incidents/${inc.id}`)}
                    className="hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-mono-md text-secondary">
                          {inc.incidentNumber}
                        </span>
                        <span className="font-title text-title-md text-on-surface">
                          {inc.title}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-body text-body-md text-on-surface-variant">
                      {inc.affectedSystemName}
                    </td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={inc.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inc.status} />
                    </td>
                    <td className="px-4 py-3 font-body text-body-md text-on-surface">
                      {inc.assignedTo}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right 4 cols: Recurring Problems & Recent Activity */}
        <aside className="xl:col-span-4 flex flex-col gap-6">
          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 card-shadow flex flex-col gap-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-title text-title-lg text-on-surface">Recurring Problems</h2>
              <span className="font-label text-label-md text-secondary">Demo data</span>
            </header>
            <div className="flex flex-col gap-3 divide-y divide-outline-variant/60">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-title text-title-md text-on-surface">
                    Settlement Pool Exhaustion
                  </span>
                  <span className="font-mono text-mono-md text-error tabular-nums">4x / 14d</span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Core Settlement API • Temporary workaround active
                </p>
              </div>
              <div className="pt-3 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-title text-title-md text-on-surface">
                    ADFS Token Cache Desync
                  </span>
                  <span className="font-mono text-mono-md text-warning tabular-nums">3x / 30d</span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Identity Gateway • Permanent fix pending
                </p>
              </div>
            </div>
            <footer className="pt-3 border-t border-outline-variant/60 flex justify-end">
              <Link
                href="/correlation"
                className="inline-flex items-center gap-1 font-label text-label-lg text-secondary hover:text-primary-container"
              >
                <span>Inspect correlated clusters</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </footer>
          </article>

          <article className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
            <header className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">Recent Activity</h2>
              <span className="font-body text-body-sm text-on-surface-variant">UTC</span>
            </header>
            <ul className="flex flex-col gap-3">
              {auditLogs.slice(0, 4).map((entry) => (
                <li key={entry.id} className="flex items-start gap-3">
                  <span className="w-2 h-2 rounded-full bg-secondary mt-1.5 shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <p className="font-body text-body-sm text-on-surface">
                      <strong>{entry.actor}</strong> — {entry.action} on{" "}
                      <span className="font-mono text-secondary">{entry.entityId}</span>
                    </p>
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {entry.timestampUtc}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </article>
        </aside>
      </div>
    </AppShell>
  );
}
