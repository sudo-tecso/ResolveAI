"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RotateCcw, UserPlus, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingState } from "@/components/ui/StateBanners";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiAuditLog, ApiRole, ApiUserProfile } from "@/services/api";

type AdminTab = "users" | "roles" | "audit" | "settings";

export default function AdministrationPage() {
  const {
    currentUser,
    users: demoUsers,
    roles: demoRoles,
    auditLogs: demoAuditLogs,
    resetDemoData,
  } = useDemo();

  const [activeTab, setActiveTab] = useState<AdminTab>("users");
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<unknown>(null);
  const [liveUsers, setLiveUsers] = useState<ApiUserProfile[]>([]);
  const [liveRoles, setLiveRoles] = useState<ApiRole[]>([]);
  const [liveAudit, setLiveAudit] = useState<ApiAuditLog[]>([]);
  const [resetNotice, setResetNotice] = useState(false);

  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provName, setProvName] = useState("");
  const [provEmail, setProvEmail] = useState("");
  const [provPassword, setProvPassword] = useState("");
  const [provRoleId, setProvRoleId] = useState("");
  const [provDept, setProvDept] = useState("IT Operations");
  const [provStatus, setProvStatus] = useState<string | null>(null);
  const [provSubmitting, setProvSubmitting] = useState(false);

  const isAdmin = currentUser.roleTitle === "Administrator";

  const loadAdmin = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    setError(null);
    try {
      const [uRes, rRes] = await Promise.all([api.listUsers(), api.listRoles()]);
      setLiveUsers(uRes);
      setLiveRoles(rRes);
      if (!provRoleId && rRes[0]?.id) setProvRoleId(rRes[0].id);
      if (activeTab === "audit") {
        const logs = await api.listAuditLogs(50);
        setLiveAudit(logs);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, provRoleId]);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  const handleProvisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (provSubmitting) return;
    setProvStatus(null);

    if (!isSupabaseConfigured) {
      setProvStatus(
        "Demo mode: Configure frontend/.env.local to provision live Supabase Auth users."
      );
      return;
    }

    setProvSubmitting(true);
    try {
      await api.provisionUser({
        full_name: provName.trim(),
        email: provEmail.trim(),
        temporary_password: provPassword,
        role_id: provRoleId,
        department: provDept.trim(),
      });
      setProvStatus(`Provisioned ${provEmail} successfully.`);
      setProvName("");
      setProvEmail("");
      setProvPassword("");
      await loadAdmin();
    } catch (err) {
      setProvStatus(err instanceof Error ? err.message : "Provisioning failed.");
    } finally {
      setProvSubmitting(false);
    }
  };

  const handleToggleActive = async (userId: string, currentActive: boolean) => {
    try {
      await api.updateUser(userId, { is_active: !currentActive });
      await loadAdmin();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <AppShell
      breadcrumbs={[{ label: "Management" }, { label: "Administration" }]}
      topBarRight={<DemoBadge label={isSupabaseConfigured ? "Live Supabase" : "DEMO UI ONLY"} />}
    >
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Platform Administration
        </h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Manage user directory, roles, audit logs, and platform settings.
        </p>
      </section>

      <div role="tablist" aria-label="Administration sections" className="flex flex-wrap gap-1.5 border-b border-outline-variant/80 pb-2">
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
                active ? "bg-secondary text-on-secondary" : "text-on-surface-variant hover:bg-surface-container-low"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {isSupabaseConfigured && loading ? (
        <LoadingState label="Loading administration data..." />
      ) : isSupabaseConfigured && error ? (
        <ErrorState error={error} onRetry={loadAdmin} />
      ) : (
        <>
          {activeTab === "users" && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-body text-body-sm text-on-surface-variant">
                  Administrator-provisioned onboarding (self-signup disabled)
                </span>
                {(isAdmin || !isSupabaseConfigured) && (
                  <button
                    type="button"
                    onClick={() => {
                      setProvisionOpen(true);
                      setProvStatus(null);
                    }}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-md"
                  >
                    <UserPlus className="w-4 h-4" />
                    Provision user
                  </button>
                )}
              </div>

              <div className="w-full overflow-x-auto bg-surface-container-lowest border border-outline-variant/80 rounded-md shadow-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-outline-variant/80 bg-surface-container-low/60">
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Name</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Email</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Role</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Department</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Status</th>
                      {isSupabaseConfigured && isAdmin && (
                        <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Action</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/60">
                    {(isSupabaseConfigured ? liveUsers : demoUsers).map((u) => {
                      const name = "fullName" in u ? u.fullName : u.full_name;
                      const role = "roleTitle" in u ? u.roleTitle : u.roles?.role_name ?? "User";
                      const active = "isActive" in u ? u.isActive : u.is_active;
                      return (
                        <tr key={u.id}>
                          <td className="px-4 py-3 font-title text-title-md text-on-surface">{name}</td>
                          <td className="px-4 py-3 font-mono text-mono-md text-on-surface-variant">{u.email}</td>
                          <td className="px-4 py-3 font-body text-body-md text-on-surface">{role}</td>
                          <td className="px-4 py-3 font-body text-body-md text-on-surface-variant">{u.department}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-sm font-label text-label-md ${
                                active ? "bg-success-container text-on-success-container" : "bg-error-container text-on-error-container"
                              }`}
                            >
                              {active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          {isSupabaseConfigured && isAdmin && (
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => handleToggleActive(u.id, active)}
                                className="font-label text-label-md text-secondary hover:underline"
                              >
                                {active ? "Deactivate" : "Activate"}
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "roles" && (
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <h2 className="font-title text-title-lg text-on-surface">Role Definitions</h2>
              <ul className="divide-y divide-outline-variant/60 text-body-md">
                {(isSupabaseConfigured ? liveRoles : demoRoles).map((r) => (
                  <li key={r.id} className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <div>
                      <strong className="text-on-surface">{"roleName" in r ? r.roleName : r.role_name}</strong>
                      <p className="font-body text-body-sm text-on-surface-variant">{r.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {activeTab === "audit" && (
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-3">
              <h2 className="font-title text-title-lg text-on-surface">Recent Audit Activity</h2>
              <ul className="divide-y divide-outline-variant/60 text-body-sm">
                {(isSupabaseConfigured ? liveAudit : demoAuditLogs).map((log) => {
                  const actor = "actor" in log ? log.actor : log.profiles?.full_name ?? "System";
                  const entityType = "entityType" in log ? log.entityType : log.entity_type;
                  const entityId = "entityId" in log ? log.entityId : log.entity_id;
                  const ts =
                    "timestampUtc" in log
                      ? log.timestampUtc
                      : new Date(log.created_at).toUTCString();
                  return (
                    <li key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1">
                      <span>
                        <strong>{actor}</strong> — {log.action} ({entityType}:{" "}
                        <span className="font-mono text-secondary">{entityId}</span>)
                      </span>
                      <span className="font-mono text-on-surface-variant tabular-nums">{ts}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {activeTab === "settings" && (
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-4">
              <h2 className="font-title text-title-lg text-on-surface">Platform Settings</h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                {isSupabaseConfigured
                  ? "Connected to Supabase Cloud & FastAPI backend."
                  : "Running in Phase 1 standalone demo mode."}
              </p>
              {!isSupabaseConfigured && (
                <>
                  {resetNotice && (
                    <div className="p-3 rounded bg-success-container text-on-success-container font-body text-body-sm">
                      Demo dataset restored to initial baseline.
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
                </>
              )}
            </section>
          )}
        </>
      )}

      {provisionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-lg p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">Provision New User</h2>
              <button type="button" onClick={() => setProvisionOpen(false)} className="p-1 rounded text-on-surface-variant hover:bg-surface-container-low">
                <X className="w-4 h-4" />
              </button>
            </div>
            {provStatus && (
              <p className="p-3 rounded bg-info-container text-on-info-container font-body text-body-sm">{provStatus}</p>
            )}
            <form onSubmit={handleProvisionSubmit} className="flex flex-col gap-3">
              <input type="text" required placeholder="Full name" value={provName} onChange={(e) => setProvName(e.target.value)} className="rounded border border-outline-variant px-3 py-2 text-body-md" />
              <input type="email" required placeholder="Corporate email" value={provEmail} onChange={(e) => setProvEmail(e.target.value)} className="rounded border border-outline-variant px-3 py-2 text-body-md" />
              <input type="password" required minLength={8} placeholder="Temporary password (min 8 chars)" value={provPassword} onChange={(e) => setProvPassword(e.target.value)} className="rounded border border-outline-variant px-3 py-2 text-body-md" />
              <select value={provRoleId} onChange={(e) => setProvRoleId(e.target.value)} className="rounded border border-outline-variant px-3 py-2 text-body-md">
                {(isSupabaseConfigured ? liveRoles : demoRoles).map((r) => (
                  <option key={r.id} value={r.id}>
                    {"roleName" in r ? r.roleName : r.role_name}
                  </option>
                ))}
              </select>
              <input type="text" required placeholder="Department" value={provDept} onChange={(e) => setProvDept(e.target.value)} className="rounded border border-outline-variant px-3 py-2 text-body-md" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setProvisionOpen(false)} className="px-3 py-2 rounded border border-outline-variant font-label text-label-md">Cancel</button>
                <button type="submit" disabled={provSubmitting} className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-md disabled:opacity-60">
                  {provSubmitting ? "Creating..." : "Create user"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
