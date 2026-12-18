"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Info, Upload } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiConfigurationItem } from "@/services/api";
import { IncidentCategory, IncidentSeverity } from "@/types/resolveai";

export default function ReportNewIncidentPage() {
  const router = useRouter();
  const { configurationItems: demoCIs, currentUser, createIncident } = useDemo();

  const [liveCIs, setLiveCIs] = useState<ApiConfigurationItem[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<IncidentCategory>("Application");
  const [severity, setSeverity] = useState<IncidentSeverity>("Critical");
  const [selectedCiId, setSelectedCiId] = useState("");
  const [detectedAt, setDetectedAt] = useState("2026-12-16T10:35");
  const [attachedFiles, setAttachedFiles] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSelectedCiId(demoCIs[0]?.name ?? "Core Settlement API");
      return;
    }
    api
      .listConfigurationItems()
      .then((items) => {
        setLiveCIs(items);
        if (items[0]?.id) setSelectedCiId(items[0].id);
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : "Failed to load configuration items.");
      });
  }, [demoCIs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setCreatedId(null);

    if (title.trim().length < 3) {
      setErrorMsg("Enter an incident title (at least 3 characters).");
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg("Provide a problem description and observed symptoms (at least 10 characters).");
      return;
    }

    if (isSupabaseConfigured) {
      setIsSubmitting(true);
      try {
        const created = await api.createIncident({
          title: title.trim(),
          description: description.trim(),
          category,
          severity,
          configuration_item_id: selectedCiId || null,
        });
        setCreatedId(created.incident_number);
        router.push(`/incidents/${created.id}`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to create incident.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const created = createIncident({
      title,
      description,
      category,
      severity,
      affectedSystemName: selectedCiId || "Core Settlement API",
      detectedAt,
      reporter: currentUser.shortName,
    });
    setCreatedId(created.id);
    setTimeout(() => {
      router.push(`/incidents/${created.id}`);
    }, 350);
  };

  return (
    <AppShell breadcrumbs={[{ label: "Incidents", href: "/incidents" }, { label: "Report New Incident" }]}>
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
        <section className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-headline text-headline-lg text-on-surface">Report New Incident</h1>
            <DemoBadge label={isSupabaseConfigured ? "Live intake" : "Demo intake"} />
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            Log an operational issue to create a persisted incident record.
          </p>
        </section>

        {!isSupabaseConfigured && (
          <div className="flex items-center gap-3 p-4 rounded-md bg-info-container/60 border border-info/20 text-on-info-container">
            <Info className="w-5 h-5 shrink-0" />
            <p className="font-body text-body-sm">
              <strong>Demo Mode:</strong> Submitting creates a local demonstration record in browser state.
            </p>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="flex items-center gap-3 p-4 rounded-md bg-error-container text-on-error-container border border-error/20">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="font-body text-body-sm">{errorMsg}</p>
          </div>
        )}

        {createdId && (
          <div role="status" className="flex items-center justify-between gap-3 p-4 rounded-md bg-success-container text-on-success-container border border-success/20">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <p className="font-body text-body-sm">
                <strong>{createdId} created.</strong> Opening Incident Details...
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 w-full">
              <span className="font-label text-label-md text-on-surface">Incident title *</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g., SWIFT Payment Gateway intermittent 504 timeouts"
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 w-full">
              <span className="font-label text-label-md text-on-surface">Problem description &amp; observed symptoms *</span>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                placeholder="Describe error codes, affected customer/internal journeys, and when symptoms began..."
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Category *</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as IncidentCategory)}
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                >
                  <option value="Application">Application Performance</option>
                  <option value="Database">Database Connectivity</option>
                  <option value="Authentication">Authentication / SSO</option>
                  <option value="Network">Network &amp; Switch</option>
                  <option value="Capacity">Infrastructure Capacity</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Severity *</span>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                >
                  <option value="Critical">Critical (P1 — Core Service Impact)</option>
                  <option value="High">High (P2 — Degraded Operations)</option>
                  <option value="Medium">Medium (P3 — Partial Impact)</option>
                  <option value="Low">Low (P4 — Minor / Non-urgent)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Affected system (CI) *</span>
                <select
                  value={selectedCiId}
                  onChange={(e) => setSelectedCiId(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                >
                  {isSupabaseConfigured
                    ? liveCIs.map((ci) => (
                        <option key={ci.id} value={ci.id}>{ci.name}</option>
                      ))
                    : demoCIs.map((ci) => (
                        <option key={ci.id} value={ci.name}>{ci.name}</option>
                      ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Detected date &amp; time (UTC)</span>
                <input
                  type="datetime-local"
                  value={detectedAt}
                  onChange={(e) => setDetectedAt(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Reporter</span>
                <input
                  type="text"
                  value={currentUser.fullName}
                  readOnly
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-body-md text-on-surface-variant"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Diagnostic logs (optional)</span>
              <label className="border border-dashed border-outline-variant rounded-md p-6 bg-surface-container-low/40 hover:bg-surface-container-low/70 cursor-pointer flex flex-col items-center justify-center gap-1 text-center">
                <Upload className="w-6 h-6 text-on-surface-variant" />
                <p className="font-body text-body-sm text-on-surface">Select stack traces or metric exports</p>
                <input
                  type="file"
                  multiple
                  className="sr-only"
                  onChange={(e) => setAttachedFiles(Array.from(e.target.files ?? []).map((f) => f.name))}
                />
              </label>
              {attachedFiles.length > 0 && (
                <p className="font-mono text-mono-sm text-secondary mt-1">Selected: {attachedFiles.join(", ")}</p>
              )}
            </div>
          </div>

          <footer className="pt-4 border-t border-outline-variant/60 flex items-center justify-end gap-3">
            <Link
              href="/incidents"
              className="inline-flex items-center justify-center px-4 py-2 min-h-10 rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary hover:bg-primary-container font-label text-label-lg disabled:opacity-60"
            >
              {isSubmitting ? "Submitting..." : isSupabaseConfigured ? "Create incident" : "Create demo incident"}
            </button>
          </footer>
        </form>
      </div>
    </AppShell>
  );
}
