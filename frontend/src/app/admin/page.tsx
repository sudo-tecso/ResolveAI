"use client";

import React, { useState } from "react";
import { RotateCcw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";

type AdminTab = "users" | "roles" | "audit" | "settings";

export default function AdministrationPage() {
  const { users, roles, auditLogs, resetDemoData } = useDemo();
  const [activeTab, setActiveTab] = useState<AdminTab>("users");
  const [resetNotice, setResetNotice] = useState(false);

  return (
    <AppShell
      breadcrumbs={[{ label: "Management" }, { label: "Administration" }]}
      topBarRight={<DemoBadge label="DEMO UI ONLY" />}
    >
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Platform Administration
        </h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Manage demonstration user directory, roles, departments, audit logs, and prototype
          settings.
        </p>
      </section>

      {/* Admin Tabs */}
      <div
        role="tablist"
        aria-label="Administration sections"
        className="flex flex-wrap gap-1.5 border-b border-outline-variant/80 pb-2"
      >
        {(
          [
            { key: "users", label: "Users" },
            { key: "roles", label: "Roles & Permissions" },
            { key: "audit", label: "Audit Logs" },
            { key: "settings", label: "Settings" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-2 rounded font-label text-label-md transition-colors ${
                active
                  ? "bg-secondary text-on-secondary"
                  : "text-on-surface-variant hover:bg-surface-container-low"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Panel 1: Users */}
      {activeTab === "users" && (
        <section className="w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant/80 rounded-md shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant/80 bg-surface-container-low/60">
                <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                  Name
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                  Email
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                  Role
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                  Department
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-title text-title-md text-on-surface">
                    {u.fullName}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-md text-on-surface-variant">
                    {u.email}
                  </td>
                  <td className="px-4 py-3 font-body text-body-md text-on-surface">
                    {u.roleTitle}
                  </td>
                  <td className="px-4 py-3 font-body text-body-md text-on-surface-variant">
                    {u.department}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
                      {u.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Panel 2: Roles & Permissions */}
      {activeTab === "roles" && (
        <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
          <h2 className="font-title text-title-lg text-on-surface">Role Definitions (Demo)</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Phase 1 displays illustrative role scopes only; real authorization will be enforced via
            FastAPI RBAC and Supabase Row Level Security policies in Phase 2.
          </p>
          <ul className="divide-y divide-outline-variant/60 text-body-md">
            {roles.map((r) => (
              <li key={r.id} className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                <div>
                  <strong className="text-on-surface">{r.roleName}</strong>
                  <p className="font-body text-body-sm text-on-surface-variant">{r.description}</p>
                </div>
                <span className="font-body text-body-sm text-secondary">{r.scopeSummary}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Panel 3: Audit Logs */}
      {activeTab === "audit" && (
        <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
          <h2 className="font-title text-title-lg text-on-surface">
            Recent Audit Activity (Demo)
          </h2>
          <ul className="divide-y divide-outline-variant/60 text-body-sm">
            {auditLogs.map((log) => (
              <li key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1">
                <span>
                  <strong>{log.actor}</strong> — {log.action} ({log.entityType}:{" "}
                  <span className="font-mono text-secondary">{log.entityId}</span>)
                </span>
                <span className="font-mono text-on-surface-variant tabular-nums">
                  {log.timestampUtc}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Panel 4: Settings */}
      {activeTab === "settings" && (
        <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
          <h2 className="font-title text-title-lg text-on-surface">Prototype Settings</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Phase 1 is running in standalone demonstration mode with synthetic banking IT data
            persisted in browser storage.
          </p>
          {resetNotice && (
            <div className="p-3 rounded bg-success-container text-on-success-container font-body text-body-sm">
              Demo dataset restored to initial Phase 1 baseline.
            </div>
          )}
          <div>
            <button
              type="button"
              onClick={() => {
                resetDemoData();
                setResetNotice(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-lg"
            >
              <RotateCcw className="w-4 h-4 text-secondary" />
              Reset demo dataset
            </button>
          </div>
        </section>
      )}
    </AppShell>
  );
}
