"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  FolderKanban,
  Loader2,
  Play,
  Square,
  XCircle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/common/PageHeader";
import { DemoBadge } from "@/components/common/DocTypeBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import { ErrorState } from "@/components/common/ErrorState";
import { JsonViewer } from "@/components/common/JsonViewer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { buildAnalysisRequest } from "@/utils/buildAnalysisRequest";
import { getPreflightChecks } from "@/utils/validation";
import { analyzeEligibility } from "@/services/analysisService";
import { createId } from "@/utils/id";
import type { AnalysisError, AnalysisRun } from "@/types";
import { cn } from "@/lib/utils";

type StageKey = "preparing" | "sending" | "waiting" | "validating" | "done" | "error";

const STAGES: Array<{ key: Exclude<StageKey, "done" | "error">; label: string }> = [
  { key: "preparing", label: "Preparing" },
  { key: "sending", label: "Sending" },
  { key: "waiting", label: "Waiting for n8n" },
  { key: "validating", label: "Validating response" },
];

export function AnalysisWorkspace({ initialCaseId }: { initialCaseId?: string }) {
  const router = useRouter();
  const { hydrated, cases, recordRun, toast } = useApp();

  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    initialCaseId ? decodeURIComponent(initialCaseId) : ""
  );
  const [payloadOpen, setPayloadOpen] = useState(false);

  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState<StageKey | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [lastError, setLastError] = useState<AnalysisError | null>(null);
  const [lastRawResponse, setLastRawResponse] = useState<unknown>(undefined);
  const [lastValidationErrors, setLastValidationErrors] = useState<string[]>([]);
  const [lastRunId, setLastRunId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const stageTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialCaseId) {
      setSelectedCaseId(decodeURIComponent(initialCaseId));
    } else if (hydrated && !selectedCaseId && cases.length > 0 && cases[0]) {
      setSelectedCaseId(cases[0].case_id);
    }
  }, [initialCaseId, hydrated, selectedCaseId, cases]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (stageTimerRef.current) window.clearTimeout(stageTimerRef.current);
    };
  }, []);

  const activeCase = useMemo(
    () => cases.find((c) => c.case_id === selectedCaseId),
    [cases, selectedCaseId]
  );

  const preflight = useMemo(
    () => (activeCase ? getPreflightChecks(activeCase) : []),
    [activeCase]
  );
  const allChecksPass = preflight.length > 0 && preflight.every((p) => p.passed);

  const requestPayload = useMemo(
    () => (activeCase ? buildAnalysisRequest(activeCase) : null),
    [activeCase]
  );

  const clearTimers = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (stageTimerRef.current) {
      window.clearTimeout(stageTimerRef.current);
      stageTimerRef.current = null;
    }
  };

  const handleAnalyze = async () => {
    if (!activeCase || !requestPayload || running) return;

    setLastError(null);
    setLastRawResponse(undefined);
    setLastValidationErrors([]);
    setLastRunId(null);
    setRunning(true);
    setStage("preparing");
    setElapsedMs(0);

    const startedIso = new Date().toISOString();
    const startPerf = performance.now();
    const runId = createId("run");
    const controller = new AbortController();
    abortRef.current = controller;

    timerRef.current = window.setInterval(() => {
      setElapsedMs(Math.round(performance.now() - startPerf));
    }, 100);

    // Brief staged transitions while request is in flight
    stageTimerRef.current = window.setTimeout(() => {
      setStage("sending");
      stageTimerRef.current = window.setTimeout(() => {
        setStage("waiting");
      }, 250);
    }, 150);

    const result = await analyzeEligibility(requestPayload, {
      signal: controller.signal,
    });

    clearTimers();
    setElapsedMs(result.duration_ms);
    setRunning(false);
    abortRef.current = null;

    if (result.ok) {
      setStage("validating");
      const finishedIso = new Date().toISOString();
      const run: AnalysisRun = {
        run_id: runId,
        case_id: activeCase.case_id,
        case_snapshot: {
          student_name: activeCase.student_name,
          company_name: activeCase.company_name,
          drive_name: activeCase.drive_name,
          question: activeCase.question,
          document_count: activeCase.documents.length,
          is_demo: activeCase.is_demo,
        },
        request: requestPayload,
        response: result.data,
        raw_response: result.rawData,
        raw_text: result.rawText,
        validation: result.validation,
        started_at: startedIso,
        finished_at: finishedIso,
        duration_ms: result.duration_ms,
      };
      recordRun(run);
      setStage("done");
      setLastRunId(runId);
      toast({
        title: "Analysis completed",
        description: `Verified decision: ${result.data.decision.toUpperCase()}`,
        variant: "success",
      });
      router.push(
        `/results/${encodeURIComponent(activeCase.case_id)}?runId=${encodeURIComponent(runId)}`
      );
      return;
    }

    // Handle error or invalid response (still saved to history!)
    const finishedIso = new Date().toISOString();
    const run: AnalysisRun = {
      run_id: runId,
      case_id: activeCase.case_id,
      case_snapshot: {
        student_name: activeCase.student_name,
        company_name: activeCase.company_name,
        drive_name: activeCase.drive_name,
        question: activeCase.question,
        document_count: activeCase.documents.length,
        is_demo: activeCase.is_demo,
      },
      request: requestPayload,
      raw_response: result.rawData,
      raw_text: result.rawText,
      validation: result.validation,
      error: result.error,
      started_at: startedIso,
      finished_at: finishedIso,
      duration_ms: result.duration_ms,
    };

    // Store every attempt (including invalid, failed, timeout, network, and cancelled runs)
    recordRun(run);

    setStage("error");
    setLastError(result.error);
    setLastRawResponse(result.rawData);
    setLastValidationErrors(result.validation?.errors ?? []);
    setLastRunId(runId);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const currentStageIndex = stage
    ? STAGES.findIndex((s) => s.key === stage)
    : -1;

  if (!hydrated) return <LoadingState rows={4} />;

  if (cases.length === 0) {
    return (
      <div className="space-y-6 animate-fade-in">
        <PageHeader
          title="Analysis"
          description="Submit a placement eligibility case to your connected n8n workflow via POST /api/context-war."
        />
        <EmptyState
          icon={FolderKanban}
          title="No cases available to analyze"
          description="Create a case with at least 1 document first, then return here to run verification."
          action={
            <Button asChild>
              <Link href="/cases/new">Create New Case</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto animate-fade-in">
      <PageHeader
        title="Eligibility Analysis"
        description="Run pre-flight checks, inspect the exact request payload, and invoke POST /api/context-war."
        badge={activeCase?.is_demo ? <DemoBadge /> : undefined}
      />

      {/* Case Selector */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Select Case</CardTitle>
          <CardDescription>
            Choose a case to inspect and submit to your connected n8n backend.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Select
            value={selectedCaseId}
            onValueChange={(val) => {
              setSelectedCaseId(val);
              setLastError(null);
              setStage(null);
              setLastRawResponse(undefined);
              setLastValidationErrors([]);
            }}
            disabled={running}
          >
            <SelectTrigger aria-label="Select case to analyze">
              <SelectValue placeholder="Choose a case..." />
            </SelectTrigger>
            <SelectContent>
              {cases.map((c) => (
                <SelectItem key={c.case_id} value={c.case_id}>
                  {c.case_id} — {c.student_name} ({c.company_name} · 
                  {c.documents.length} docs)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {activeCase && (
            <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-navy-800 dark:text-navy-300">
                      {activeCase.case_id}
                    </span>
                    <span className="text-sm font-semibold text-foreground">
                      {activeCase.student_name}
                    </span>
                    {activeCase.is_demo && <DemoBadge className="text-[9px]" />}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {activeCase.company_name} · {activeCase.drive_name}
                  </p>
                </div>
                <Badge variant="outline" className="font-mono">
                  {activeCase.documents.length} / 30 Documents
                </Badge>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Question
                </p>
                <p className="mt-0.5 text-sm text-foreground">
                  {activeCase.question}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {activeCase && (
        <>
          {/* Pre-flight checklist */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Pre-flight Checklist</CardTitle>
              <CardDescription>
                All structural checks must pass before submitting to the judge
                pipeline.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {preflight.map((check) => (
                  <div
                    key={check.id}
                    className={cn(
                      "flex items-start gap-2.5 rounded-md border p-3 text-xs",
                      check.passed
                        ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-800/50 dark:bg-emerald-950/20"
                        : "border-rose-200 bg-rose-50/40 dark:border-rose-800/50 dark:bg-rose-950/20"
                    )}
                  >
                    {check.passed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-semibold text-foreground">
                        {check.label}
                      </p>
                      <p className="text-muted-foreground mt-0.5">
                        {check.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Action controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  <span className="tabular-nums">
                    Elapsed: {(elapsedMs / 1000).toFixed(1)}s (25s client timeout)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {running && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCancel}
                    >
                      <Square className="h-3.5 w-3.5" />
                      Cancel
                    </Button>
                  )}
                  <Button
                    type="button"
                    disabled={!allChecksPass || running}
                    onClick={handleAnalyze}
                  >
                    {running ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        Analyze Eligibility
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Staged progress indicator */}
          {stage && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Execution Progress</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="grid gap-3 sm:grid-cols-4">
                  {STAGES.map((item, idx) => {
                    const isCurrent = running && stage === item.key;
                    const isDone =
                      stage === "done" ||
                      (currentStageIndex > idx && stage !== "error");

                    return (
                      <li
                        key={item.key}
                        className={cn(
                          "flex items-center gap-2 rounded-md border px-3 py-2.5 text-xs font-medium",
                          isCurrent &&
                            "border-navy-600 bg-navy-50 text-navy-900 dark:bg-navy-900/50 dark:text-navy-100",
                          isDone &&
                            "border-emerald-200 bg-emerald-50/60 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-300",
                          !isCurrent &&
                            !isDone &&
                            "text-muted-foreground bg-muted/20"
                        )}
                      >
                        {isCurrent ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        ) : isDone ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 opacity-40 shrink-0" />
                        )}
                        <span>{item.label}</span>
                      </li>
                    );
                  })}
                </ol>
              </CardContent>
            </Card>
          )}

          {/* Error panel */}
          {lastError && (
            <ErrorState
              title="Analysis did not succeed"
              errorType={lastError.type}
              message={lastError.message}
              onRetry={handleAnalyze}
            >
              {lastValidationErrors.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-xs">
                  {lastValidationErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
              {lastRunId && (
                <div>
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`/results/${encodeURIComponent(activeCase.case_id)}?runId=${encodeURIComponent(lastRunId)}`}
                    >
                      Open Results & Raw JSON
                    </Link>
                  </Button>
                </div>
              )}
              {lastRawResponse !== undefined && (
                <JsonViewer
                  data={lastRawResponse}
                  title="Raw Invalid Backend Response"
                  maxHeightClass="max-h-64"
                />
              )}
            </ErrorState>
          )}

          {/* Collapsible request payload preview */}
          {requestPayload && (
            <Card>
              <CardHeader className="py-3.5">
                <button
                  type="button"
                  onClick={() => setPayloadOpen((o) => !o)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <div>
                    <CardTitle className="text-sm">
                      Preview request payload
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Exact JSON sent to{" "}
                      <code className="font-mono">POST /api/context-war</code>{" "}
                      ({requestPayload.documents.length} serialized document
                      records).
                    </CardDescription>
                  </div>
                  {payloadOpen ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>
              </CardHeader>
              {payloadOpen && (
                <CardContent className="pt-0">
                  <JsonViewer
                    data={requestPayload}
                    title="POST /api/context-war Request Body"
                    maxHeightClass="max-h-[420px]"
                  />
                </CardContent>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
