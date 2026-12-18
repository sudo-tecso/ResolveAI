"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FilterX, PlusCircle, Search, SearchX } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge, SeverityBadge, StatusBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiIncident } from "@/services/api";

function AllIncidentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { incidents: demoIncidents } = useDemo();

  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [severityFilter, setSeverityFilter] = useState(searchParams.get("severity") ?? "all");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") ?? "all");
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get("category") ?? "all");
  const [sortBy, setSortBy] = useState<"created_at" | "severity">("created_at");
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [liveRows, setLiveRows] = useState<ApiIncident[]>([]);
  const [liveTotal, setLiveTotal] = useState(0);
  const [liveTotalPages, setLiveTotalPages] = useState(1);

  const loadLive = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.listIncidents({
        status: statusFilter,
        severity: severityFilter,
        category: categoryFilter,
        q: query.trim() || undefined,
        sort_by: sortBy,
        sort_dir: "desc",
        page,
        page_size: pageSize,
      });
      setLiveRows(res.items);
      setLiveTotal(res.total);
      setLiveTotalPages(res.total_pages);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter, categoryFilter, query, sortBy, page]);

  useEffect(() => {
    void loadLive();
  }, [loadLive]);

  const demoFiltered = useMemo(() => {
    if (isSupabaseConfigured) return [];
    const q = query.trim().toLowerCase();
    const sevWeight: Record<string, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 };
    const items = demoIncidents.filter((inc) => {
      const matchesQ =
        !q ||
        inc.incidentNumber.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.affectedSystemName.toLowerCase().includes(q);
      const matchesSev = severityFilter === "all" || inc.severity === severityFilter;
      const matchesStatus = statusFilter === "all" || inc.status === statusFilter;
      const matchesCategory = categoryFilter === "all" || inc.category === categoryFilter;
      return matchesQ && matchesSev && matchesStatus && matchesCategory;
    });
    if (sortBy === "severity") {
      return [...items].sort((a, b) => sevWeight[b.severity] - sevWeight[a.severity]);
    }
    return items;
  }, [demoIncidents, query, severityFilter, statusFilter, categoryFilter, sortBy]);

  const totalCount = isSupabaseConfigured ? liveTotal : demoFiltered.length;
  const totalPages = isSupabaseConfigured
    ? liveTotalPages
    : Math.max(1, Math.ceil(demoFiltered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const rows = isSupabaseConfigured
    ? liveRows
    : demoFiltered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const resetFilters = () => {
    setQuery("");
    setSeverityFilter("all");
    setStatusFilter("all");
    setCategoryFilter("all");
    setPage(1);
  };

  return (
    <AppShell breadcrumbs={[{ label: "Incidents" }, { label: "All Incidents" }]}>
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-headline text-headline-lg text-on-surface">All Incidents</h1>
            <DemoBadge label={isSupabaseConfigured ? "Live Supabase" : "Demo data"} />
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            Browse, filter, and inspect active and resolved banking infrastructure incidents.
          </p>
        </div>

        <Link
          href="/incidents/new"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary shadow-xs hover:bg-primary-container font-label text-label-lg transition-colors"
        >
          <PlusCircle className="w-[18px] h-[18px]" />
          Report new incident
        </Link>
      </section>

      <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by ID, title, or description..."
              aria-label="Filter incidents"
              className="w-full rounded border border-outline-variant bg-surface-container-lowest pl-9 pr-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
          >
            <option value="all">All severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
          >
            <option value="all">All statuses</option>
            <option value="Open">Open</option>
            <option value="Investigating">Investigating</option>
            <option value="Pending">Pending</option>
            <option value="Resolved">Resolved</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
          >
            <option value="all">All categories</option>
            <option value="Application">Application</option>
            <option value="Database">Database</option>
            <option value="Authentication">Authentication</option>
            <option value="Network">Network</option>
            <option value="Capacity">Capacity</option>
          </select>

          <select
            aria-label="Sort incidents"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "created_at" | "severity")}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
          >
            <option value="created_at">Sort: Newest first</option>
            <option value="severity">Sort: Severity</option>
          </select>
        </div>

        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-10 rounded text-secondary hover:bg-secondary-container/40 font-label text-label-lg"
        >
          <FilterX className="w-[18px] h-[18px]" />
          Reset filters
        </button>
      </section>

      {isSupabaseConfigured && loading ? (
        <LoadingState label="Loading incidents from FastAPI..." />
      ) : isSupabaseConfigured && error ? (
        <ErrorState error={error} onRetry={loadLive} />
      ) : (
        <section className="flex flex-col gap-3">
          {rows.length > 0 ? (
            <div className="w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant/80 rounded-md shadow-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/80 bg-surface-container-low/60">
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">ID</th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Incident title</th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Category</th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Severity</th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Status</th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Affected system</th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface">Reported</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {rows.map((inc) => {
                    const num = "incidentNumber" in inc ? inc.incidentNumber : inc.incident_number;
                    const sys =
                      "affectedSystemName" in inc
                        ? inc.affectedSystemName
                        : inc.configuration_items?.name ?? "Unassigned CI";
                    const dt =
                      "reportedAtUtc" in inc
                        ? inc.reportedAtUtc
                        : new Date(inc.created_at).toLocaleString("en-GB", { timeZone: "UTC" });
                    const st = inc.status === "Closed" ? "Resolved" : inc.status;
                    return (
                      <tr
                        key={inc.id}
                        onClick={() => router.push(`/incidents/${inc.id}`)}
                        className="hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={`/incidents/${inc.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-mono text-mono-md text-secondary hover:underline"
                          >
                            {num}
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-title text-title-md text-on-surface">{inc.title}</td>
                        <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">{inc.category}</td>
                        <td className="px-4 py-3"><SeverityBadge severity={inc.severity} /></td>
                        <td className="px-4 py-3"><StatusBadge status={st} /></td>
                        <td className="px-4 py-3 font-body text-body-md text-on-surface-variant">{sys}</td>
                        <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant tabular-nums">{dt}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-2">
              <SearchX className="w-7 h-7 text-on-surface-variant" />
              <h2 className="font-title text-title-lg text-on-surface">No incidents match your filters</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Try clearing your search query or resetting the severity and status filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-md"
              >
                Reset all filters
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-body-sm text-on-surface-variant">
            <span className="tabular-nums">
              Showing {rows.length} of {totalCount} incidents (Page {safePage} of {totalPages})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface disabled:opacity-50 disabled:cursor-not-allowed font-label text-label-md"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface disabled:opacity-50 disabled:cursor-not-allowed font-label text-label-md"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}
    </AppShell>
  );
}

export default function AllIncidentsPage() {
  return (
    <Suspense fallback={<div className="p-8 font-body text-body-md text-on-surface-variant">Loading incidents...</div>}>
      <AllIncidentsContent />
    </Suspense>
  );
}
