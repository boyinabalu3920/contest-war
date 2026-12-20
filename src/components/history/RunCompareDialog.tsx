"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { DecisionBadge } from "@/components/common/DecisionBadge";
import { JsonViewer } from "@/components/common/JsonViewer";
import { formatDate, formatDuration } from "@/utils/format";
import type { AnalysisRun } from "@/types";

interface RunCompareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leftRun: AnalysisRun | null;
  rightRun: AnalysisRun | null;
}

export function RunCompareDialog({
  open,
  onOpenChange,
  leftRun,
  rightRun,
}: RunCompareDialogProps) {
  if (!leftRun || !rightRun) return null;

  const leftEvidence = leftRun.response?.evidence ?? [];
  const rightEvidence = rightRun.response?.evidence ?? [];
  const leftSet = new Set(leftEvidence);
  const rightSet = new Set(rightEvidence);
  const allIds = Array.from(new Set([...leftEvidence, ...rightEvidence]));

  const decisionChanged =
    leftRun.response?.decision !== rightRun.response?.decision;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>Compare Runs — {leftRun.case_id}</DialogTitle>
          <DialogDescription>
            Side-by-side comparison of two analysis runs for the same case.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant={decisionChanged ? "warning" : "success"}>
              {decisionChanged ? "Decision Changed" : "Decision Identical"}
            </Badge>
            <span className="text-muted-foreground">
              Comparing {allIds.length} unique evidence ID(s)
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {[
              { label: "Run A", run: leftRun, otherSet: rightSet },
              { label: "Run B", run: rightRun, otherSet: leftSet },
            ].map(({ label, run, otherSet }) => (
              <div key={run.run_id} className="rounded-lg border p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">{label}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {run.run_id}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground space-y-0.5">
                  <p>{formatDate(run.started_at, "short")}</p>
                  <p>
                    Duration: {formatDuration(run.duration_ms)} · Docs sent: 
                    {run.request.documents.length}
                  </p>
                </div>
                <div>
                  {run.error ? (
                    <Badge variant="danger">{run.error.type}</Badge>
                  ) : (
                    <DecisionBadge decision={run.response?.decision} />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Evidence IDs ({run.response?.evidence.length ?? 0})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(run.response?.evidence ?? []).length === 0 ? (
                      <span className="text-xs text-muted-foreground">None</span>
                    ) : (
                      (run.response?.evidence ?? []).map((id) => (
                        <Badge
                          key={id}
                          variant={otherSet.has(id) ? "success" : "warning"}
                          className="font-mono"
                        >
                          {id} {otherSet.has(id) ? "" : "(only here)"}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <JsonViewer
                  data={run.raw_response ?? run.response ?? run.error ?? {}}
                  title={`${label} Response`}
                  maxHeightClass="max-h-56"
                />
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
