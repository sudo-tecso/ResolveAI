import React from "react";
import { AlertCircle, Loader2, Lock } from "lucide-react";
import { ApiError } from "@/services/api";

export function LoadingState({ label = "Loading records..." }: { label?: string }) {
  return (
    <div
      role="status"
      className="bg-surface-container-lowest border border-outline-variant/80 rounded-md p-8 flex items-center justify-center gap-3 text-on-surface-variant"
    >
      <Loader2 className="w-5 h-5 animate-spin text-secondary" />
      <span className="font-body text-body-md">{label}</span>
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const isAuthErr =
    error instanceof ApiError && (error.status === 401 || error.status === 403);
  const message =
    error instanceof Error ? error.message : "An unexpected error occurred.";

  return (
    <div
      role="alert"
      className={`border rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        isAuthErr
          ? "bg-warning-container/40 border-warning/30 text-on-warning-container"
          : "bg-error-container border-error/20 text-on-error-container"
      }`}
    >
      <div className="flex items-start gap-3">
        {isAuthErr ? (
          <Lock className="w-5 h-5 mt-0.5 shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
        )}
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-label-md">
            {isAuthErr ? "Authorization Required" : "Unable to load data"}
          </span>
          <p className="font-body text-body-sm">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-low shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
}
