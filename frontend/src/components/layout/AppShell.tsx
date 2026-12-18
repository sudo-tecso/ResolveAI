"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  BrainCircuit,
  ChevronRight,
  FlaskConical,
  GitFork,
  ListChecks,
  LogOut,
  Menu,
  Network,
  PlusCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useDemo } from "@/features/demo/DemoContext";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface AppShellProps {
  breadcrumbs: BreadcrumbItem[];
  topBarRight?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ breadcrumbs, topBarRight, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    incidents,
    currentUser,
    notifications,
    isAuthenticated,
    authLoading,
    signOutDemo,
    resetDemoData,
  } = useDemo();

  useEffect(() => {
    if (isSupabaseConfigured && !authLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [authLoading, isAuthenticated, router]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const activeIncidentCount = incidents.filter(
    (inc) => !inc.isHistoricalOnly && inc.status !== "Resolved"
  ).length;

  const navGroups = [
    {
      label: "Overview",
      items: [
        {
          label: "Dashboard",
          href: "/dashboard",
          icon: Activity,
          activeMatch: (p: string) => p === "/dashboard",
        },
      ],
    },
    {
      label: "Incidents",
      items: [
        {
          label: "All Incidents",
          href: "/incidents",
          icon: ListChecks,
          badge: activeIncidentCount,
          activeMatch: (p: string) =>
            p === "/incidents" || (p.startsWith("/incidents/") && p !== "/incidents/new"),
        },
        {
          label: "Report New Incident",
          href: "/incidents/new",
          icon: PlusCircle,
          activeMatch: (p: string) => p === "/incidents/new",
        },
      ],
    },
    {
      label: "Intelligence",
      items: [
        {
          label: "AI Incident Analysis",
          href: "/ai-analysis",
          icon: BrainCircuit,
          activeMatch: (p: string) =>
            p === "/ai-analysis" || p === "/similar-incidents" || p === "/recommendations",
        },
        {
          label: "Incident Correlation",
          href: "/correlation",
          icon: GitFork,
          activeMatch: (p: string) => p === "/correlation",
        },
      ],
    },
    {
      label: "Investigation",
      items: [
        {
          label: "Investigation Workspace",
          href: "/workspace",
          icon: FlaskConical,
          activeMatch: (p: string) => p === "/workspace",
        },
      ],
    },
    {
      label: "Knowledge",
      items: [
        {
          label: "Knowledge Base",
          href: "/knowledge-base",
          icon: BookOpen,
          activeMatch: (p: string) => p === "/knowledge-base",
        },
      ],
    },
    {
      label: "Management",
      items: [
        {
          label: "Analytics and Reports",
          href: "/analytics",
          icon: BarChart3,
          activeMatch: (p: string) => p === "/analytics",
        },
        {
          label: "Administration",
          href: "/admin",
          icon: ShieldCheck,
          activeMatch: (p: string) => p === "/admin",
        },
      ],
    },
  ];

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    router.push(q ? `/incidents?q=${encodeURIComponent(q)}` : "/incidents");
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between select-none">
      <div className="flex flex-col gap-6 p-4">
        <div className="flex items-center justify-between px-2 pt-1">
          <Link href="/dashboard" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <div className="w-8 h-8 rounded bg-secondary text-on-secondary flex items-center justify-center shadow-sm">
              <Network className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-title-md text-on-primary tracking-tight">
                ResolveAI
              </span>
              <span className="font-body text-body-sm text-on-primary-container">
                Incident Intelligence
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded text-on-primary-container hover:bg-primary-container"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex flex-col gap-4">
          {navGroups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <span className="px-2 font-label text-label-sm text-on-primary-container/80 uppercase tracking-wider">
                {group.label}
              </span>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.activeMatch(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center justify-between gap-3 px-3 py-2 rounded transition-colors duration-150 ${
                      isActive
                        ? "bg-primary-container text-on-primary font-medium"
                        : "text-on-primary-container hover:bg-primary-container/60 hover:text-on-primary"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`w-[18px] h-[18px] ${
                          isActive ? "text-secondary-container" : ""
                        }`}
                      />
                      <span className="font-label text-label-lg">{item.label}</span>
                    </span>
                    {"badge" in item && typeof item.badge === "number" && (
                      <span className="px-2 py-0.5 rounded-full bg-primary-container border border-on-primary-container/20 text-on-primary-container font-mono text-mono-sm tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="p-4 border-t border-primary-container">
        <div className="p-3 rounded bg-primary-container/70 flex flex-col gap-1">
          <span className="font-label text-label-md text-on-primary">Phase 1 Demo Mode</span>
          <span className="font-body text-body-sm text-on-primary-container">
            Synthetic banking IT data • No live backend
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-surface">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[260px] shrink-0 bg-primary text-on-primary border-r border-primary-container sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-on-surface/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[260px] max-w-[85vw] h-full bg-primary text-on-primary overflow-y-auto shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Translucent Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-surface-bright/85 backdrop-blur-md border-b border-outline-variant/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-body-sm text-on-surface-variant truncate">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 && <ChevronRight className="w-4 h-4 shrink-0 text-outline" />}
                    {crumb.href && !isLast ? (
                      <Link
                        href={crumb.href}
                        className="font-label text-label-md text-secondary hover:underline truncate"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span
                        className={
                          isLast
                            ? "font-title text-title-md text-on-surface truncate"
                            : "font-label text-label-md truncate"
                        }
                      >
                        {crumb.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {topBarRight}

            <form onSubmit={handleGlobalSearch} className="hidden md:flex items-center relative w-64 xl:w-72">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search INC-ID, system, or symptom..."
                aria-label="Global incident search"
                className="w-full rounded border border-outline-variant bg-surface-container-low/70 pl-9 pr-3 py-1.5 text-body-sm text-on-surface placeholder:text-on-surface-variant focus:bg-surface-container-lowest focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none transition-colors"
              />
            </form>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container-lowest text-on-surface-variant border border-outline-variant hover:bg-surface-container-low hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary transition-colors"
              >
                <Bell className="w-[18px] h-[18px]" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-error" />
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface-container-lowest border border-outline-variant rounded-md shadow-lg p-4 z-40 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-title text-title-md text-on-surface">Operational Alerts</span>
                    <span className="font-label text-label-md text-secondary">Demo</span>
                  </div>
                  <div className="flex flex-col gap-2.5 divide-y divide-outline-variant/60">
                    {notifications.map((n) => (
                      <Link
                        key={n.id}
                        href={n.incidentId ? `/incidents/${n.incidentId}` : "/incidents"}
                        onClick={() => setNotifOpen(false)}
                        className="pt-2 first:pt-0 flex flex-col gap-0.5 hover:opacity-80"
                      >
                        <span
                          className={`font-label text-label-md ${
                            n.severity === "critical" ? "text-error" : "text-secondary"
                          }`}
                        >
                          {n.title}
                        </span>
                        <p className="font-body text-body-sm text-on-surface-variant">{n.description}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative pl-3 border-l border-outline-variant/80">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 text-left rounded p-1 hover:bg-surface-container-low transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary flex items-center justify-center font-label text-label-md">
                  {currentUser.initials}
                </div>
                <div className="hidden sm:flex flex-col">
                  <span className="font-label text-label-md text-on-surface">
                    {currentUser.fullName}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {currentUser.roleTitle}
                  </span>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-surface-container-lowest border border-outline-variant rounded-md shadow-lg p-2 z-40 flex flex-col gap-1">
                  <div className="px-3 py-2 border-b border-outline-variant/60">
                    <p className="font-label text-label-md text-on-surface">{currentUser.fullName}</p>
                    <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                      {currentUser.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetDemoData();
                      setProfileOpen(false);
                    }}
                    className="flex items-center gap-2 px-3 py-2 rounded text-left font-body text-body-sm text-on-surface hover:bg-surface-container-low"
                  >
                    <RotateCcw className="w-4 h-4 text-secondary" />
                    Reset demo dataset
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      signOutDemo();
                      setProfileOpen(false);
                      router.push("/login");
                    }}
                    className="flex items-center gap-2 px-3 py-2 rounded text-left font-body text-body-sm text-error hover:bg-error-container/50"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out (Demo)
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}
