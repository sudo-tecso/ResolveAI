"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Info, Upload } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";
import { IncidentCategory, IncidentSeverity } from "@/types/resolveai";

export default function ReportNewIncidentPage() {
  const router = useRouter();
  const { configurationItems, currentUser, createIncident } = useDemo();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<IncidentCategory>("Application");
  const [severity, setSeverity] = useState<IncidentSeverity>("Critical");
  const [affectedSystemName, setAffectedSystemName] = useState(
    configurationItems[0]?.name ?? "Core Settlement API"
  );
  const [detectedAt, setDetectedAt] = useState("2026-12-16T10:35");
  const [attachedFiles, setAttachedFiles] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCreatedId(null);

    if (!title.trim()) {
      setErrorMsg("Enter an incident title to continue.");
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg("Provide a problem description and observed symptoms (at least 10 characters).");
      return;
    }

    const created = createIncident({
      title,
      description,
      category,
      severity,
      affectedSystemName,
      detectedAt,
      reporter: currentUser.shortName,
    });
    setCreatedId(created.id);
    setTimeout(() => {
      router.push(`/incidents/${created.id}`);
    }, 500);
  };

  return (
    <AppShell breadcrumbs={[{ label: "Incidents", href: "/incidents" }, { label: "Report New Incident" }]}>
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
        <section className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-headline text-headline-lg text-on-surface">Report New Incident</h1>
            <DemoBadge label="Demo intake" />
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            Log an operational issue to create a demonstration record and prepare it for AI
            similarity matching.
          </p>
        </section>

        {/* Demo Notice */}
        <div className="flex items-center gap-3 p-4 rounded-md bg-info-container/60 border border-info/20 text-on-info-container">
          <Info className="w-5 h-5 shrink-0" />
          <p className="font-body text-body-sm">
            <strong>Phase 1 Prototype Notice:</strong> Submitting this form creates a local
            demonstration record in frontend state only. No production ticket or live AI call is
            triggered.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-3 p-4 rounded-md bg-error-container text-on-error-container border border-error/20"
          >
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="font-body text-body-sm">{errorMsg}</p>
          </div>
        )}

        {createdId && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 p-4 rounded-md bg-success-container text-on-success-container border border-success/20"
          >
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <p className="font-body text-body-sm">
                <strong>{createdId} created (Demo).</strong> Opening Incident Details...
              </p>
            </div>
            <Link href={`/incidents/${createdId}`} className="font-label text-label-lg underline shrink-0">
              Open Incident Details
            </Link>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-6 shadow-xs flex flex-col gap-6"
        >
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 w-full">
              <span className="font-label text-label-md text-on-surface">Incident title *</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g., SWIFT Payment Gateway intermittent 504 timeouts"
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 w-full">
              <span className="font-label text-label-md text-on-surface">
                Problem description &amp; observed symptoms *
              </span>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                placeholder="Describe error codes, affected customer/internal journeys, and when symptoms began..."
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Category *</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as IncidentCategory)}
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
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
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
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
                <span className="font-label text-label-md text-on-surface">
                  Affected system (CI) *
                </span>
                <select
                  value={affectedSystemName}
                  onChange={(e) => setAffectedSystemName(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
                >
                  {configurationItems.map((ci) => (
                    <option key={ci.id} value={ci.name}>
                      {ci.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">
                  Detected date &amp; time (UTC)
                </span>
                <input
                  type="datetime-local"
                  value={detectedAt}
                  onChange={(e) => setDetectedAt(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-secondary focus:outline-none"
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

            {/* Attachment Dropzone */}
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">
                Diagnostic logs or screenshots (optional)
              </span>
              <label className="border border-dashed border-outline-variant rounded-md p-6 bg-surface-container-low/40 hover:bg-surface-container-low/70 cursor-pointer flex flex-col items-center justify-center gap-1 text-center transition-colors">
                <Upload className="w-6 h-6 text-on-surface-variant" />
                <p className="font-body text-body-sm text-on-surface">
                  Select stack traces, heap dumps, or metric exports
                </p>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Demo UI only • Files remain local and are not uploaded
                </span>
                <input
                  type="file"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    const names = Array.from(e.target.files ?? []).map((f) => f.name);
                    setAttachedFiles(names);
                  }}
                />
              </label>
              {attachedFiles.length > 0 && (
                <p className="font-mono text-mono-sm text-secondary mt-1">
                  Selected (demo): {attachedFiles.join(", ")}
                </p>
              )}
            </div>
          </div>

          <footer className="pt-4 border-t border-outline-variant/60 flex items-center justify-end gap-3">
            <Link
              href="/incidents"
              className="inline-flex items-center justify-center px-4 py-2 min-h-10 rounded bg-surface-container-lowest text-on-surface border border-outline-variant shadow-xs hover:bg-surface-container-low font-label text-label-lg transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-10 rounded bg-secondary text-on-secondary shadow-xs hover:bg-primary-container font-label text-label-lg transition-colors"
            >
              Create demo incident
            </button>
          </footer>
        </form>
      </div>
    </AppShell>
  );
}
