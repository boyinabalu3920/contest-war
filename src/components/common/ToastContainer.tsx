"use client";

import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { cn } from "@/lib/utils";

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  // Keep the live region mounted so the first toast is announced reliably.
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className={cn(
        "fixed bottom-4 right-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 no-print",
        toasts.length === 0 && "pointer-events-none"
      )}
    >
      {toasts.map((t) => {
        const variant = t.variant ?? "default";
        const Icon =
          variant === "success"
            ? CheckCircle2
            : variant === "error"
              ? AlertCircle
              : variant === "warning"
                ? AlertTriangle
                : Info;
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              "flex items-start gap-3 rounded-lg border bg-card p-3.5 shadow-lg animate-fade-in",
              variant === "success" && "border-emerald-200 dark:border-emerald-800",
              variant === "error" && "border-rose-200 dark:border-rose-800",
              variant === "warning" && "border-amber-200 dark:border-amber-800"
            )}
          >
            <Icon
              className={cn(
                "h-4 w-4 mt-0.5 shrink-0",
                variant === "success" && "text-emerald-600",
                variant === "error" && "text-rose-600",
                variant === "warning" && "text-amber-600",
                variant === "default" && "text-navy-700 dark:text-navy-300"
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
