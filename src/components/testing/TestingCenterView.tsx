"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  Square,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { JsonViewer } from "@/components/common/JsonViewer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  LIVE_SCENARIO_FIXTURES,
  VALIDATOR_TEST_FIXTURES,
} from "@/data/testFixtures";
import { validateAnalysisResponse } from "@/services/validateResponse";
import { analyzeEligibility } from "@/services/analysisService";
import { calculateTestScore } from "@/utils/scoring";
import { downloadJson, formatDuration } from "@/utils/format";
import { caseRepository } from "@/services/caseRepository";
import { api } from "@/services/apiClient";
import { useApp } from "@/context/AppContext";
import type {
  LiveScenarioFixture,
  TestExecutionResult,
  TestStatus,
  ValidatorTestFixture,
} from "@/types";

function StatusBadge({ status }: { status: TestStatus }) {
  if (status === "PASS") {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" />
        PASS
      </Badge>
    );
  }
  if (status === "FAIL") {
    return (
      <Badge variant="danger">
        <XCircle className="h-3 w-3" />
        FAIL
      </Badge>
    );
  }
  if (status === "ERROR") {
    return (
      <Badge variant="warning">
        <AlertCircle className="h-3 w-3" />
        ERROR
      </Badge>
    );
  }
  if (status === "RUNNING") {
    return (
      <Badge variant="info">
        <Loader2 className="h-3 w-3 animate-spin" />
        RUNNING
      </Badge>
    );
  }
  return <Badge variant="slate">NOT RUN</Badge>;
}

export function TestingCenterView() {
  const { toast, backendOnline } = useApp();

  const [results, setResults] = useState<Record<string, TestExecutionResult>>(
    {}
  );
  const [resultsHydrated, setResultsHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (backendOnline) {
        try {
          const stored = await api.getTestResults();
          if (!active) return;
          setResults((stored as unknown as Record<string, TestExecutionResult>) ?? {});
          setResultsHydrated(true);
          return;
        } catch {
          // Fall back to browser storage below.
        }
      }
      if (!active) return;
      setResults(caseRepository.getTestResults());
      setResultsHydrated(true);
    })();
    return () => { active = false; };
  }, [backendOnline]);

  useEffect(() => {
    if (!resultsHydrated) return;
    const timer = window.setTimeout(() => {
      if (backendOnline) {
        Object.values(results).forEach((result) => {
          api.saveTestResult(result.testId, result as unknown as Record<string, unknown>).catch(() => undefined);
        });
      } else {
        try {
          caseRepository.saveTestResults(results);
        } catch {
          // Keep in-memory results visible; storage may be unavailable/quota-limited.
        }
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [results, resultsHydrated, backendOnline]);
  const [runningAll, setRunningAll] = useState(false);
  const [runningScope, setRunningScope] = useState<"all" | "validator" | "live" | null>(
    null
  );
  const [progressText, setProgressText] = useState("");
  const [apiAlert, setApiAlert] = useState<string | null>(null);
  const [inspectItem, setInspectItem] = useState<{
    title: string;
    input: unknown;
    expected: unknown;
    result: TestExecutionResult;
  } | null>(null);

  const stopRequestedRef = useRef(false);
  const abortRef = useRef<Set<AbortController>>(new Set());

  const getResult = (id: string): TestExecutionResult =>
    results[id] ?? { testId: id, status: "NOT_RUN" };

  const setResult = (res: TestExecutionResult) => {
    setResults((prev) => ({ ...prev, [res.testId]: res }));
  };

  const runValidatorTest = (fixture: ValidatorTestFixture): TestExecutionResult => {
    const start = performance.now();
    const validation = validateAnalysisResponse(
      fixture.candidateResponse,
      fixture.inputDocs
    );
    const duration_ms = Math.round((performance.now() - start) * 100) / 100;
    const hint = fixture.expectedErrorHint?.trim().toLowerCase();
    const hintMatched =
      !hint ||
      validation.errors.some((error) => error.toLowerCase().includes(hint));
    const passed = validation.valid === fixture.expectedValid && hintMatched;

    const result: TestExecutionResult = {
      testId: fixture.id,
      status: passed ? "PASS" : "FAIL",
      executedAt: new Date().toISOString(),
      duration_ms,
      actualValid: validation.valid,
      validationErrors: validation.errors,
      rawResponse: fixture.candidateResponse,
      summary: validation.valid
        ? "VALID"
        : `INVALID: ${validation.errors.join("; ")}`,
    };
    setResult(result);
    return result;
  };

  const runLiveTest = async (
    fixture: LiveScenarioFixture
  ): Promise<TestExecutionResult> => {
    stopRequestedRef.current = false;
    setResult({ testId: fixture.id, status: "RUNNING" });
    const controller = new AbortController();
    abortRef.current.add(controller);

    const response = await analyzeEligibility(
      {
        case_id: fixture.case_id,
        question: fixture.question,
        documents: fixture.documents,
      },
      { signal: controller.signal }
    ).finally(() => {
      abortRef.current.delete(controller);
    });

    if (!response.ok) {
      if (response.error.type === "aborted") {
        const res: TestExecutionResult = {
          testId: fixture.id,
          status: "NOT_RUN",
          errorMessage: "Stopped by user.",
        };
        setResult(res);
        return res;
      }

      if (response.error.type === "invalid_response") {
        const res: TestExecutionResult = {
          testId: fixture.id,
          status: "FAIL",
          executedAt: new Date().toISOString(),
          duration_ms: response.duration_ms,
          actualValid: false,
          validationErrors: response.validation?.errors ?? [],
          errorType: response.error.type,
          errorMessage: response.error.message,
          rawResponse: response.rawData,
          decisionScore: 0,
          evidenceScore: 0,
          totalScore: 0,
          summary: `INVALID RESPONSE: ${response.error.message}`,
        };
        setResult(res);
        return res;
      }

      setApiAlert(
        `API returned ${response.error.type.toUpperCase()}: ${response.error.message}`
      );
      const res: TestExecutionResult = {
        testId: fixture.id,
        status: "ERROR",
        executedAt: new Date().toISOString(),
        duration_ms: response.duration_ms,
        errorType: response.error.type,
        errorMessage: response.error.message,
        summary: `[${response.error.type}] ${response.error.message}`,
      };
      setResult(res);
      return res;
    }

    // Keep earlier API error alerts visible until the suite is restarted/reset,
    // so the banner never contradicts rows that still show ERROR.
    const score = calculateTestScore(
      fixture.expectedDecision,
      fixture.expectedEvidence,
      response.data.decision,
      response.data.evidence
    );

    const passed =
      response.data.decision === fixture.expectedDecision &&
      score.evidenceScore === 60;

    const res: TestExecutionResult = {
      testId: fixture.id,
      status: passed ? "PASS" : "FAIL",
      executedAt: new Date().toISOString(),
      duration_ms: response.duration_ms,
      actualValid: true,
      actualDecision: response.data.decision,
      actualEvidence: response.data.evidence,
      rawResponse: response.rawData,
      decisionScore: score.decisionScore,
      evidenceScore: score.evidenceScore,
      totalScore: score.totalScore,
      summary: `${response.data.decision} [${response.data.evidence.join(", ")}]`,
    };
    setResult(res);
    return res;
  };

  const handleRunValidatorAll = () => {
    stopRequestedRef.current = false;
    setRunningScope("validator");
    for (const fixture of VALIDATOR_TEST_FIXTURES) {
      runValidatorTest(fixture);
    }
    setRunningScope(null);
    toast({
      title: "Validator suite completed",
      description: `Executed ${VALIDATOR_TEST_FIXTURES.length} local browser tests.`,
      variant: "success",
    });
  };

  const handleRunLiveAll = async () => {
    stopRequestedRef.current = false;
    setRunningAll(true);
    setRunningScope("live");
    setApiAlert(null);

    for (let i = 0; i < LIVE_SCENARIO_FIXTURES.length; i += 1) {
      if (stopRequestedRef.current) break;
      const fixture = LIVE_SCENARIO_FIXTURES[i]!;
      setProgressText(
        `Running live test ${i + 1} / ${LIVE_SCENARIO_FIXTURES.length}: ${fixture.name}`
      );
      await runLiveTest(fixture);
    }

    setRunningAll(false);
    setRunningScope(null);
    setProgressText("");
  };

  const handleRunAll = async () => {
    stopRequestedRef.current = false;
    setRunningAll(true);
    setRunningScope("all");
    setApiAlert(null);

    for (const v of VALIDATOR_TEST_FIXTURES) {
      if (stopRequestedRef.current) break;
      runValidatorTest(v);
    }

    for (let i = 0; i < LIVE_SCENARIO_FIXTURES.length; i += 1) {
      if (stopRequestedRef.current) break;
      const fixture = LIVE_SCENARIO_FIXTURES[i]!;
      setProgressText(
        `Running live test ${i + 1} / ${LIVE_SCENARIO_FIXTURES.length}: ${fixture.name}`
      );
      await runLiveTest(fixture);
    }

    setRunningAll(false);
    setRunningScope(null);
    setProgressText("");
  };

  const handleStop = () => {
    stopRequestedRef.current = true;
    for (const controller of abortRef.current) {
      controller.abort();
    }
    abortRef.current.clear();
    setProgressText("Stopping...");
  };

  const handleReset = () => {
    handleStop();
    setResults({});
    try {
      caseRepository.clearTestResults();
    } catch {
      // local state is still reset for this session
    }
    setApiAlert(null);
    toast({ title: "Test results reset to NOT RUN" });
  };

  const handleExport = () => {
    downloadJson(`context-war-test-results-${Date.now()}.json`, {
      exported_at: new Date().toISOString(),
      validator_tests: VALIDATOR_TEST_FIXTURES.map((f) => ({
        number: f.number,
        name: f.name,
        expectedValid: f.expectedValid,
        result: getResult(f.id),
      })),
      live_scenarios: LIVE_SCENARIO_FIXTURES.map((f) => ({
        number: f.number,
        name: f.name,
        case_id: f.case_id,
        expectedDecision: f.expectedDecision,
        expectedEvidence: f.expectedEvidence,
        result: getResult(f.id),
      })),
    });
  };

  const summary = useMemo(() => {
    const allIds = [
      ...VALIDATOR_TEST_FIXTURES.map((t) => t.id),
      ...LIVE_SCENARIO_FIXTURES.map((t) => t.id),
    ];
    let pass = 0;
    let fail = 0;
    let error = 0;
    let notRun = 0;

    for (const id of allIds) {
      const status = results[id]?.status ?? "NOT_RUN";
      if (status === "PASS") pass += 1;
      else if (status === "FAIL") fail += 1;
      else if (status === "ERROR") error += 1;
      else notRun += 1;
    }

    // Average only responses that were actually scored. Failed transport/invalid
    // response rows must not be silently counted as zero or omitted inconsistently.
    const liveScores = LIVE_SCENARIO_FIXTURES.map((f) => results[f.id])
      .filter(
        (res): res is TestExecutionResult =>
          Boolean(res) &&
          typeof res?.totalScore === "number" &&
          res.errorType === undefined
      )
      .map((res) => res.totalScore as number);
    const avgScore =
      liveScores.length > 0
        ? (
            liveScores.reduce((a, b) => a + b, 0) / liveScores.length
          ).toFixed(1)
        : "—";

    return { total: allIds.length, pass, fail, error, notRun, avgScore };
  }, [results]);

  const hasRunningLive = LIVE_SCENARIO_FIXTURES.some(
    (f) => results[f.id]?.status === "RUNNING"
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Testing Center"
        description="Run local validator unit checks (11–15) and live API scenario fixtures (1–10, 16) against POST /api/context-war. Every test starts as NOT RUN."
        actions={
          <>
            {runningAll || hasRunningLive ? (
              <Button variant="destructive" onClick={handleStop}>
                <Square className="h-4 w-4" />
                Stop
              </Button>
            ) : (
              <Button onClick={handleRunAll}>
                <Play className="h-4 w-4" />
                Run All Tests
              </Button>
            )}
            <Button variant="outline" onClick={handleReset} disabled={runningAll}>
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
            <Button variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4" />
              Export JSON
            </Button>
          </>
        }
      />

      {/* Stats */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        <StatCard
          title="Total Tests"
          value={summary.total}
          subtitle={`${summary.notRun} not run`}
          icon={FlaskConical}
          tone="navy"
        />
        <StatCard
          title="Passed"
          value={summary.pass}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Failed"
          value={summary.fail}
          icon={XCircle}
          tone="rose"
        />
        <StatCard
          title="API Errors"
          value={summary.error}
          icon={AlertCircle}
          tone="amber"
        />
        <StatCard
          title="Avg Live Score"
          value={summary.avgScore === "—" ? "—" : `${summary.avgScore} / 100`}
          subtitle="40 dec + 60 evid"
          icon={FlaskConical}
          tone="slate"
        />
      </div>

      {runningAll && progressText && (
        <Alert variant="info">
          <Loader2 className="h-4 w-4 animate-spin" />
          <AlertTitle>Sequential Execution In Progress</AlertTitle>
          <AlertDescription className="text-xs">{progressText}</AlertDescription>
        </Alert>
      )}

      {apiAlert && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Backend API Unavailable or Returned Error</AlertTitle>
          <AlertDescription className="text-xs">
            {apiAlert} — Live tests require{" "}
            <code className="font-mono">N8N_URL</code> to be configured on the
            server.
          </AlertDescription>
        </Alert>
      )}

      {/* Group A: Validator Tests */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Group A: Local Validator Tests (11–15)</CardTitle>
              <CardDescription>
                Executed locally in the browser against{" "}
                <code className="font-mono">validateAnalysisResponse</code>. No
                backend required.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={runningAll || runningScope === "validator"}
              onClick={handleRunValidatorAll}
            >
              <Play className="h-3.5 w-3.5" />
              Run Validator Tests
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Test Name</TableHead>
                <TableHead>Input</TableHead>
                <TableHead>Expected Result</TableHead>
                <TableHead>Actual Result</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {VALIDATOR_TEST_FIXTURES.map((fixture) => {
                const res = getResult(fixture.id);
                return (
                  <TableRow key={fixture.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {fixture.number}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-foreground text-sm">
                        {fixture.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {fixture.description}
                      </p>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground max-w-[200px] truncate">
                      {JSON.stringify(fixture.candidateResponse)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={fixture.expectedValid ? "success" : "danger"}>
                        {fixture.expectedValid ? "VALID" : "INVALID"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs max-w-[230px]">
                      {res.status === "NOT_RUN" ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span className="line-clamp-2" title={res.summary}>
                          {res.summary}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={res.status} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={runningAll}
                          onClick={() => runValidatorTest(fixture)}
                        >
                          <Play className="h-3 w-3" />
                          Run
                        </Button>
                        {res.status !== "NOT_RUN" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() =>
                              setInspectItem({
                                title: `Validator ${fixture.number}: ${fixture.name}`,
                                input: {
                                  inputDocs: fixture.inputDocs,
                                  candidateResponse: fixture.candidateResponse,
                                },
                                expected: { valid: fixture.expectedValid },
                                result: res,
                              })
                            }
                          >
                            Details
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Group B: Live Scenario Tests */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Group B: Live Scenario Tests (1–10, 16)</CardTitle>
              <CardDescription>
                Calls <code className="font-mono">POST /api/context-war</code>{" "}
                sequentially. Evidence score ={" "}
                <code className="font-mono">
                  120 × matching / (submitted + expected)
                </code>{" "}
                + 40 decision score.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={runningAll}
              onClick={() => void handleRunLiveAll()}
            >
              <Play className="h-3.5 w-3.5" />
              Run Live Tests
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Scenario</TableHead>
                <TableHead>Input</TableHead>
                <TableHead>Expected</TableHead>
                <TableHead>Actual Result</TableHead>
                <TableHead>Score (Dec / Evid / Total)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {LIVE_SCENARIO_FIXTURES.map((fixture) => {
                const res = getResult(fixture.id);
                return (
                  <TableRow key={fixture.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {fixture.number}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-foreground text-sm">
                        {fixture.name}
                      </p>
                      <p className="text-xs text-muted-foreground max-w-[240px]">
                        {fixture.description}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      <span className="font-mono font-semibold text-foreground">
                        {fixture.case_id}
                      </span>
                      <p>{fixture.documents.length} records</p>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <p className="font-semibold text-foreground">
                        {fixture.expectedDecision}
                      </p>
                      <p className="font-mono text-muted-foreground">
                        {fixture.expectedEvidence.join(", ")}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs max-w-[200px]">
                      {res.status === "NOT_RUN" ? (
                        <span className="text-muted-foreground">—</span>
                      ) : res.status === "RUNNING" ? (
                        <span className="text-muted-foreground">Waiting…</span>
                      ) : (
                        <div className="space-y-0.5">
                          <p className="font-medium line-clamp-2" title={res.summary}>
                            {res.summary}
                          </p>
                          {res.duration_ms !== undefined && (
                            <p className="text-[11px] text-muted-foreground">
                              {formatDuration(res.duration_ms)}
                            </p>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      {res.totalScore !== undefined ? (
                        <span>
                          {res.decisionScore} + {res.evidenceScore} ={" "}
                          <strong className="text-foreground">
                            {res.totalScore}
                          </strong>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={res.status} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={runningAll}
                          onClick={() => void runLiveTest(fixture)}
                        >
                          <Play className="h-3 w-3" />
                          Run
                        </Button>
                        {res.status !== "NOT_RUN" && res.status !== "RUNNING" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() =>
                              setInspectItem({
                                title: `Live Scenario ${fixture.number}: ${fixture.name}`,
                                input: {
                                  case_id: fixture.case_id,
                                  question: fixture.question,
                                  documents: fixture.documents,
                                },
                                expected: {
                                  decision: fixture.expectedDecision,
                                  evidence: fixture.expectedEvidence,
                                },
                                result: res,
                              })
                            }
                          >
                            Details
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Details Dialog */}
      <Dialog
        open={Boolean(inspectItem)}
        onOpenChange={(open) => !open && setInspectItem(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{inspectItem?.title}</DialogTitle>
            <DialogDescription>
              Input fixture, expected output, and actual recorded result.
            </DialogDescription>
          </DialogHeader>
          {inspectItem && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={inspectItem.result.status} />
                {inspectItem.result.totalScore !== undefined && (
                  <Badge variant="outline" className="font-mono">
                    Score: {inspectItem.result.totalScore} / 100 (Decision{" "}
                    {inspectItem.result.decisionScore}, Evidence{" "}
                    {inspectItem.result.evidenceScore})
                  </Badge>
                )}
                {inspectItem.result.duration_ms !== undefined && (
                  <span className="text-muted-foreground">
                    Duration: {formatDuration(inspectItem.result.duration_ms)}
                  </span>
                )}
              </div>

              {inspectItem.result.errorMessage && (
                <Alert variant="destructive" className="py-2.5">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    {inspectItem.result.errorMessage}
                  </AlertDescription>
                </Alert>
              )}

              <JsonViewer
                data={inspectItem.expected}
                title="Expected"
                maxHeightClass="max-h-36"
              />
              <JsonViewer
                data={
                  inspectItem.result.rawResponse ??
                  inspectItem.result.validationErrors ??
                  inspectItem.result.errorMessage ??
                  {}
                }
                title="Actual Output"
                maxHeightClass="max-h-56"
              />
              <JsonViewer
                data={inspectItem.input}
                title="Submitted Input Fixture"
                maxHeightClass="max-h-56"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
