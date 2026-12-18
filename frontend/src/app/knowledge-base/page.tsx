"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Search, SearchX } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiResolution } from "@/services/api";

export default function KnowledgeBasePage() {
  const { resolutions: demoResolutions, incidents: demoIncidents } = useDemo();
  const [query, setQuery] = useState("");
  const [verifyFilter, setVerifyFilter] = useState<"all" | "verified" | "unverified">("all");
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [liveRows, setLiveRows] = useState<ApiResolution[]>([]);

  const loadKnowledge = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await api.searchKnowledgeBase(
        query.trim() || undefined,
        verifyFilter === "verified"
      );
      setLiveRows(
        verifyFilter === "unverified" ? rows.filter((r) => !r.is_verified) : rows
      );
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [query, verifyFilter]);

  useEffect(() => {
    void loadKnowledge();
  }, [loadKnowledge]);

  const demoArticles = useMemo(() => {
    if (isSupabaseConfigured) return [];
    const q = query.trim().toLowerCase();
    return demoResolutions
      .map((res) => ({
        res,
        inc: demoIncidents.find((i) => i.id === res.incidentId),
      }))
      .filter(({ res, inc }) => {
        const matchesQ =
          !q ||
          res.incidentId.toLowerCase().includes(q) ||
          res.rootCause.toLowerCase().includes(q) ||
          res.resolutionDescription.toLowerCase().includes(q) ||
          (inc?.title.toLowerCase().includes(q) ?? false);
        const matchesVerify =
          verifyFilter === "all" ||
          (verifyFilter === "verified" && res.isVerified) ||
          (verifyFilter === "unverified" && !res.isVerified);
        return matchesQ && matchesVerify;
      });
  }, [demoResolutions, demoIncidents, query, verifyFilter]);

  const items = isSupabaseConfigured ? liveRows : demoArticles;

  return (
    <AppShell
      breadcrumbs={[{ label: "Knowledge" }, { label: "Knowledge Base" }]}
      topBarRight={<DemoBadge label={isSupabaseConfigured ? "Live Supabase" : "DEMO DATA"} />}
    >
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Organisational Knowledge Base
        </h1>
        <p className="font-body text-body-md text-on-surface-variant max-w-prose">
          Verified historical resolutions, known infrastructure problems, and temporary workarounds.
        </p>
      </section>

      <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search root causes, systems, or incident IDs..."
            className="w-full rounded border border-outline-variant bg-surface-container-lowest pl-9 pr-3 py-2 text-body-md text-on-surface"
          />
        </div>
        <select
          aria-label="Filter by verification"
          value={verifyFilter}
          onChange={(e) => setVerifyFilter(e.target.value as "all" | "verified" | "unverified")}
          className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
        >
          <option value="all">All records</option>
          <option value="verified">Verified resolutions</option>
          <option value="unverified">Unverified / Workarounds</option>
        </select>
      </section>

      {isSupabaseConfigured && loading ? (
        <LoadingState label="Searching Knowledge Base..." />
      ) : isSupabaseConfigured && error ? (
        <ErrorState error={error} onRetry={loadKnowledge} />
      ) : items.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-2">
          <SearchX className="w-7 h-7 text-on-surface-variant" />
          <h2 className="font-title text-title-lg text-on-surface">
            No knowledge records match your query
          </h2>
        </div>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {items.map((entry) => {
            const isLive = !("res" in entry);
            const id = isLive ? entry.id : entry.res.id;
            const incId = isLive ? entry.incident_id : entry.res.incidentId;
            const incNum = isLive
              ? entry.incidents?.incident_number ?? incId
              : entry.res.incidentId;
            const sysName = isLive
              ? entry.incidents?.configuration_items?.name ?? "Enterprise System"
              : entry.inc?.affectedSystemName ?? "Enterprise System";
            const title = isLive
              ? entry.incidents?.title ?? entry.root_cause
              : entry.inc?.title ?? entry.res.rootCause;
            const rc = isLive ? entry.root_cause : entry.res.rootCause;
            const desc = isLive
              ? entry.resolution_description
              : entry.res.resolutionDescription;
            const verified = isLive ? entry.is_verified : entry.res.isVerified;
            const workaround = isLive ? entry.is_workaround : entry.res.isWorkaround;
            const permStatus = isLive
              ? entry.permanent_fix_status
              : entry.res.permanentFixStatus;

            return (
              <article
                key={id}
                className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2.5">
                  <header className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono text-mono-md text-secondary">
                      {incNum} • {sysName}
                    </span>
                    {verified ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified Fix
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
                        {workaround ? "Workaround • Unverified" : "Unverified"}
                      </span>
                    )}
                  </header>
                  <h2 className="font-title text-title-lg text-on-surface">{title}</h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    <strong>Root cause:</strong> {rc}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    <strong>Resolution:</strong> {desc}
                  </p>
                </div>
                <footer className="pt-3 border-t border-outline-variant/60 flex items-center justify-between text-body-sm">
                  <span className={permStatus === "Pending" ? "text-warning" : "text-on-surface-variant"}>
                    Permanent fix: {permStatus}
                  </span>
                  <Link
                    href={`/incidents/${incId}?mode=historical`}
                    className="font-label text-label-lg text-secondary hover:underline"
                  >
                    View historical record
                  </Link>
                </footer>
              </article>
            );
          })}
        </section>
      )}
    </AppShell>
  );
}
