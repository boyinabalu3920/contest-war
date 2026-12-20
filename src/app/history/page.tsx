"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Eye, GitCompare, History, Search } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/common/PageHeader";
import { DecisionBadge } from "@/components/common/DecisionBadge";
import { DemoBadge } from "@/components/common/DocTypeBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { JsonViewer } from "@/components/common/JsonViewer";
import { RunCompareDialog } from "@/components/history/RunCompareDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate, formatDuration } from "@/utils/format";
import type { AnalysisRun } from "@/types";

export default function HistoryPage() {
  const { hydrated, runs, settings, toast } = useApp();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedRun, setSelectedRun] = useState<AnalysisRun | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runs.filter((r) => {
      if (statusFilter === "valid" && !r.validation?.valid) return false;
      if (statusFilter === "invalid" && r.error?.type !== "invalid_response") {
        return false;
      }
      if (
        statusFilter === "error" &&
        (!r.error || r.error.type === "invalid_response")
      ) {
        return false;
      }
      if (
        (statusFilter === "eligible" ||
          statusFilter === "ineligible" ||
          statusFilter === "insufficient_info") &&
        r.response?.decision !== statusFilter
      ) {
        return false;
      }

      if (!q) return true;
      return (
        r.case_id.toLowerCase().includes(q) ||
        r.run_id.toLowerCase().includes(q) ||
        (r.case_snapshot?.student_name ?? "").toLowerCase().includes(q) ||
        (r.case_snapshot?.company_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [runs, search, statusFilter]);

  const toggleCompare = (run: AnalysisRun) => {
    setCompareIds((prev) => {
      if (prev.includes(run.run_id)) {
        return prev.filter((id) => id !== run.run_id);
      }
      if (prev.length === 1) {
        const first = runs.find((r) => r.run_id === prev[0]);
        if (first && first.case_id !== run.case_id) {
          toast({
            title: "Select two runs of the same case",
            description: `Currently selected run belongs to ${first.case_id}.`,
            variant: "warning",
          });
          return prev;
        }
        return [prev[0]!, run.run_id];
      }
      return [run.run_id];
    });
  };

  const compareRuns = useMemo(() => {
    if (compareIds.length !== 2) return null;
    const left = runs.find((r) => r.run_id === compareIds[0]);
    const right = runs.find((r) => r.run_id === compareIds[1]);
    if (!left || !right) return null;
    return { left, right };
  }, [compareIds, runs]);

  const columns: DataTableColumn<AnalysisRun>[] = [
    {
      key: "select",
      header: "",
      className: "w-10",
      render: (r) => (
        <Checkbox
          checked={compareIds.includes(r.run_id)}
          onCheckedChange={() => toggleCompare(r)}
          aria-label={`Select run ${r.run_id} for comparison`}
        />
      ),
    },
    {
      key: "case_id",
      header: "Case ID",
      sortable: true,
      sortValue: (r) => r.case_id,
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/results/${encodeURIComponent(r.case_id)}?runId=${encodeURIComponent(r.run_id)}`}
            className="font-mono text-xs font-semibold text-navy-800 hover:underline dark:text-navy-300"
          >
            {r.case_id}
          </Link>
          {r.case_snapshot?.is_demo && (
            <DemoBadge className="text-[9px] px-1.5 py-0" />
          )}
        </div>
      ),
    },
    {
      key: "student",
      header: "Student",
      sortable: true,
      sortValue: (r) => r.case_snapshot?.student_name ?? "",
      render: (r) => (
        <span className="font-medium text-foreground">
          {r.case_snapshot?.student_name ?? "—"}
        </span>
      ),
    },
    {
      key: "company",
      header: "Company",
      sortable: true,
      sortValue: (r) => r.case_snapshot?.company_name ?? "",
      render: (r) => (
        <span className="text-foreground">
          {r.case_snapshot?.company_name ?? "—"}
        </span>
      ),
    },
    {
      key: "decision",
      header: "Decision / Outcome",
      render: (r) =>
        r.error ? (
          <Badge
            variant={r.error.type === "aborted" ? "warning" : "danger"}
          >
            {r.error.type === "invalid_response"
              ? "INVALID"
              : r.error.type === "aborted"
                ? "CANCELLED"
                : r.error.type.toUpperCase()}
          </Badge>
        ) : (
          <DecisionBadge decision={r.response?.decision} />
        ),
    },
    {
      key: "evidence",
      header: "Evidence",
      sortable: true,
      sortValue: (r) => r.response?.evidence.length ?? 0,
      render: (r) => (
        <span className="tabular-nums text-xs">
          {r.response ? `${r.response.evidence.length} / 5` : "—"}
        </span>
      ),
    },
    {
      key: "started_at",
      header: "Date",
      sortable: true,
      sortValue: (r) => new Date(r.started_at).getTime(),
      render: (r) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {formatDate(r.started_at, settings.preferences.dateFormat)}
        </span>
      ),
    },
    {
      key: "duration_ms",
      header: "Duration",
      sortable: true,
      sortValue: (r) => r.duration_ms ?? 0,
      render: (r) => (
        <span className="tabular-nums text-xs text-muted-foreground whitespace-nowrap">
          {formatDuration(r.duration_ms)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (r) => (
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs"
          onClick={() => setSelectedRun(r)}
        >
          <Eye className="h-3 w-3" />
          Inspect
        </Button>
      ),
    },
  ];

  if (!hydrated) return <LoadingState rows={5} />;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Case History"
        description="Audit log of every analysis request and backend response stored locally. Select two runs of the same case to compare them side by side."
        actions={
          compareRuns ? (
            <Button onClick={() => setCompareOpen(true)}>
              <GitCompare className="h-4 w-4" />
              Compare Selected (2)
            </Button>
          ) : (
            <Button variant="outline" disabled>
              <GitCompare className="h-4 w-4" />
              Select 2 Same-Case Runs ({compareIds.length}/2)
            </Button>
          )
        }
      />

      {runs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No analysis runs recorded yet"
          description="Every time you run eligibility analysis through /api/context-war, the full request and response are recorded here for inspection and comparison."
          action={
            <Button asChild>
              <Link href="/analysis">Go to Analysis</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by case ID, run ID, student, or company..."
                aria-label="Search history"
                className="pl-9"
              />
            </div>

            <div className="flex items-center gap-2">
              {compareIds.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setCompareIds([])}
                >
                  Clear selection
                </Button>
              )}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]" aria-label="Filter history">
                  <SelectValue placeholder="Filter outcome" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Runs</SelectItem>
                  <SelectItem value="valid">Valid Responses</SelectItem>
                  <SelectItem value="eligible">Eligible</SelectItem>
                  <SelectItem value="ineligible">Ineligible</SelectItem>
                  <SelectItem value="insufficient_info">Insufficient Info</SelectItem>
                  <SelectItem value="invalid">Invalid Schema</SelectItem>
                  <SelectItem value="error">Network / HTTP Errors</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DataTable
            data={filtered}
            columns={columns}
            rowKey={(r) => r.run_id}
            pageSize={10}
            defaultSortKey="started_at"
            defaultSortDir="desc"
            empty={
              <EmptyState
                icon={Search}
                title="No runs match your filter"
                description="Adjust your search query or outcome filter."
              />
            }
          />
        </>
      )}

      {/* Inspect Run Dialog */}
      <Dialog
        open={Boolean(selectedRun)}
        onOpenChange={(open) => !open && setSelectedRun(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Run Details — {selectedRun?.case_id}</DialogTitle>
            <DialogDescription>
              Run ID: <span className="font-mono">{selectedRun?.run_id}</span>
            </DialogDescription>
          </DialogHeader>
          {selectedRun && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {selectedRun.error ? (
                  <Badge variant="danger">{selectedRun.error.type}</Badge>
                ) : (
                  <DecisionBadge decision={selectedRun.response?.decision} />
                )}
                <Badge
                  variant={selectedRun.validation?.valid ? "success" : "danger"}
                >
                  {selectedRun.validation?.valid ? "VALID" : "INVALID"}
                </Badge>
                <span className="text-muted-foreground">
                  {formatDate(selectedRun.started_at, "short")} · 
                  {formatDuration(selectedRun.duration_ms)}
                </span>
                <Button asChild size="sm" variant="outline" className="ml-auto h-7 text-xs">
                  <Link
                    href={`/results/${encodeURIComponent(selectedRun.case_id)}?runId=${encodeURIComponent(selectedRun.run_id)}`}
                  >
                    Open Full Results
                  </Link>
                </Button>
              </div>
              <JsonViewer
                data={selectedRun.request}
                title="Request Payload"
                maxHeightClass="max-h-56"
              />
              <JsonViewer
                data={
                  selectedRun.raw_response ??
                  selectedRun.response ??
                  selectedRun.error ??
                  {}
                }
                title="Backend Response / Error"
                maxHeightClass="max-h-64"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <RunCompareDialog
        open={compareOpen}
        onOpenChange={setCompareOpen}
        leftRun={compareRuns?.left ?? null}
        rightRun={compareRuns?.right ?? null}
      />
    </div>
  );
}
