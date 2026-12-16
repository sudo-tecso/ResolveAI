"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FilterX, PlusCircle, Search, SearchX } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge, SeverityBadge, StatusBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

function AllIncidentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { incidents } = useDemo();

  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [severityFilter, setSeverityFilter] = useState(searchParams.get("severity") ?? "all");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") ?? "all");
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get("category") ?? "all");
  const [sortOrder, setSortOrder] = useState<"newest" | "severity">("newest");
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sevWeight: Record<string, number> = {
      Critical: 4,
      High: 3,
      Medium: 2,
      Low: 1,
    };

    const items = incidents.filter((inc) => {
      const matchesQ =
        !q ||
        inc.incidentNumber.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.affectedSystemName.toLowerCase().includes(q) ||
        inc.description.toLowerCase().includes(q);
      const matchesSev = severityFilter === "all" || inc.severity === severityFilter;
      const matchesStatus = statusFilter === "all" || inc.status === statusFilter;
      const matchesCategory = categoryFilter === "all" || inc.category === categoryFilter;
      return matchesQ && matchesSev && matchesStatus && matchesCategory;
    });

    if (sortOrder === "severity") {
      return [...items].sort((a, b) => sevWeight[b.severity] - sevWeight[a.severity]);
    }
    return items;
  }, [incidents, query, severityFilter, statusFilter, categoryFilter, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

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
            <DemoBadge label="Demo data" />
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

      {/* Filter & Search Toolbar */}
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
              placeholder="Filter by ID, title, or system..."
              aria-label="Filter incidents"
              className="w-full rounded border border-outline-variant bg-surface-container-lowest pl-9 pr-3 py-2 text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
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
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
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
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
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
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as "newest" | "severity")}
            className="rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
          >
            <option value="newest">Sort: Newest first</option>
            <option value="severity">Sort: Highest severity</option>
          </select>
        </div>

        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-10 rounded text-secondary hover:bg-secondary-container/40 font-label text-label-lg transition-colors"
        >
          <FilterX className="w-[18px] h-[18px]" />
          Reset filters
        </button>
      </section>

      {/* Interactive Table */}
      <section className="flex flex-col gap-3">
        {paginated.length > 0 ? (
          <div className="w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant/80 rounded-md shadow-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/80 bg-surface-container-low/60">
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    ID
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Incident title
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Category
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Severity
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Affected system
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                    Assignee
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface">
                    Reported
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {paginated.map((inc) => (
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
                        {inc.incidentNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/incidents/${inc.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-title text-title-md text-on-surface hover:text-secondary"
                      >
                        {inc.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                      {inc.category}
                    </td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={inc.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inc.status} />
                    </td>
                    <td className="px-4 py-3 font-body text-body-md text-on-surface-variant">
                      {inc.affectedSystemName}
                    </td>
                    <td className="px-4 py-3 font-body text-body-md text-on-surface">
                      {inc.assignedTo}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant tabular-nums">
                      {inc.reportedAtUtc}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 text-center flex flex-col items-center gap-2">
            <SearchX className="w-7 h-7 text-on-surface-variant" />
            <h2 className="font-title text-title-lg text-on-surface">
              No incidents match your filters
            </h2>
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

        {/* Pagination Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-body-sm text-on-surface-variant">
          <span className="tabular-nums">
            Showing {paginated.length} of {filtered.length} matching demo incidents (Page{" "}
            {safePage} of {totalPages})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface disabled:opacity-50 disabled:cursor-not-allowed hover:bg-surface-container-low font-label text-label-md"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface disabled:opacity-50 disabled:cursor-not-allowed hover:bg-surface-container-low font-label text-label-md"
            >
              Next
            </button>
          </div>
        </div>
      </section>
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
