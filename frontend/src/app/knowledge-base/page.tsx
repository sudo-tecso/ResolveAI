"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Search, SearchX } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

export default function KnowledgeBasePage() {
  const { resolutions, incidents } = useDemo();
  const [query, setQuery] = useState("");
  const [verifyFilter, setVerifyFilter] = useState<"all" | "verified" | "unverified">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const articles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resolutions
      .map((res) => {
        const inc = incidents.find((i) => i.id === res.incidentId);
        return { res, inc };
      })
      .filter(({ res, inc }) => {
        const matchesQ =
          !q ||
          res.incidentId.toLowerCase().includes(q) ||
          res.rootCause.toLowerCase().includes(q) ||
          res.resolutionDescription.toLowerCase().includes(q) ||
          (inc?.title.toLowerCase().includes(q) ?? false) ||
          (inc?.affectedSystemName.toLowerCase().includes(q) ?? false);
        const matchesVerify =
          verifyFilter === "all" ||
          (verifyFilter === "verified" && res.isVerified) ||
          (verifyFilter === "unverified" && !res.isVerified);
        const matchesCat = categoryFilter === "all" || inc?.category === categoryFilter;
        return matchesQ && matchesVerify && matchesCat;
      });
  }, [resolutions, incidents, query, verifyFilter, categoryFilter]);

  return (
    <AppShell
      breadcrumbs={[{ label: "Knowledge" }, { label: "Knowledge Base" }]}
      topBarRight={<DemoBadge label="DEMO DATA" />}
    >
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Organisational Knowledge Base
        </h1>
        <p className="font-body text-body-md text-on-surface-variant max-w-prose">
          Verified historical resolutions, known infrastructure problems, and temporary workarounds.
          Unverified records are clearly flagged and excluded from trusted retrieval by default.
        </p>
      </section>

      {/* Search & Filter Bar */}
      <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search root causes, systems, or incident IDs..."
            className="w-full rounded border border-outline-variant bg-surface-container-lowest pl-9 pr-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by verification"
          value={verifyFilter}
          onChange={(e) => setVerifyFilter(e.target.value as "all" | "verified" | "unverified")}
          className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
        >
          <option value="all">All records</option>
          <option value="verified">Verified resolutions</option>
          <option value="unverified">Unverified / Workarounds</option>
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
        >
          <option value="all">All categories</option>
          <option value="Application">Application</option>
          <option value="Database">Database</option>
          <option value="Authentication">Authentication</option>
          <option value="Network">Network</option>
        </select>
      </section>

      {articles.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-2">
          <SearchX className="w-7 h-7 text-on-surface-variant" />
          <h2 className="font-title text-title-lg text-on-surface">
            No knowledge records match your query
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Clear your search terms or switch verification filter to view all entries.
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {articles.map(({ res, inc }) => (
            <article
              key={res.id}
              className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="flex flex-col gap-2.5">
                <header className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono text-mono-md text-secondary">
                    {res.incidentId} • {inc?.affectedSystemName ?? "Enterprise System"}
                  </span>
                  {res.isVerified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified Fix
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
                      {res.isWorkaround ? "Workaround • Unverified" : "Unverified"}
                    </span>
                  )}
                </header>
                <h2 className="font-title text-title-lg text-on-surface">
                  {inc?.title ?? res.rootCause}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  <strong>Root cause:</strong> {res.rootCause}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  <strong>Resolution:</strong> {res.resolutionDescription}
                </p>
              </div>

              <footer className="pt-3 border-t border-outline-variant/60 flex items-center justify-between text-body-sm">
                <span className={res.permanentFixStatus === "Pending" ? "text-warning" : "text-on-surface-variant"}>
                  Permanent fix: {res.permanentFixStatus}
                </span>
                <Link
                  href={`/incidents/${res.incidentId}?mode=historical`}
                  className="font-label text-label-lg text-secondary hover:underline"
                >
                  View historical record
                </Link>
              </footer>
            </article>
          ))}
        </section>
      )}
    </AppShell>
  );
}
