import React from "react";
import { IncidentSeverity, IncidentStatus, RecommendationStatus } from "@/types/resolveai";

export function DemoBadge({
  label = "Demo data",
  tone = "secondary",
}: {
  label?: string;
  tone?: "secondary" | "warning" | "info";
}) {
  const styles =
    tone === "warning"
      ? "bg-warning-container text-on-warning-container"
      : tone === "info"
        ? "bg-info-container text-on-info-container"
        : "bg-secondary-container text-on-secondary-container";
  const dot =
    tone === "warning"
      ? "bg-warning"
      : tone === "info"
        ? "bg-info"
        : "bg-secondary";

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm font-label text-label-md ${styles}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: IncidentSeverity }) {
  switch (severity) {
    case "Critical":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-error-container text-on-error-container font-label text-label-md">
          <span className="w-1.5 h-1.5 rounded-full bg-error" aria-hidden="true" />
          Critical
        </span>
      );
    case "High":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
          <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true" />
          High
        </span>
      );
    case "Medium":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-info-container text-on-info-container font-label text-label-md">
          <span className="w-1.5 h-1.5 rounded-full bg-info" aria-hidden="true" />
          Medium
        </span>
      );
    case "Low":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-surface-container text-on-surface-variant font-label text-label-md">
          <span className="w-1.5 h-1.5 rounded-full bg-outline" aria-hidden="true" />
          Low
        </span>
      );
  }
}

export function StatusBadge({ status }: { status: IncidentStatus }) {
  switch (status) {
    case "Investigating":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md">
          Investigating
        </span>
      );
    case "Open":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-info-container text-on-info-container font-label text-label-md">
          Open
        </span>
      );
    case "Pending":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-surface-container text-on-surface-variant font-label text-label-md">
          Pending
        </span>
      );
    case "Resolved":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
          <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
          Resolved
        </span>
      );
  }
}

export function RecommendationStatusBadge({ status }: { status: RecommendationStatus }) {
  switch (status) {
    case "Accepted":
      return (
        <span className="px-2.5 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container font-label text-label-md">
          Accepted
        </span>
      );
    case "Completed":
      return (
        <span className="px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container font-label text-label-md">
          Completed
        </span>
      );
    case "Rejected":
      return (
        <span className="px-2.5 py-0.5 rounded-sm bg-error-container text-on-error-container font-label text-label-md">
          Rejected
        </span>
      );
    case "Pending review":
      return (
        <span className="px-2.5 py-0.5 rounded-sm bg-surface-container text-on-surface-variant font-label text-label-md">
          Pending review
        </span>
      );
  }
}
