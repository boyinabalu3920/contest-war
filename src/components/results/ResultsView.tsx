"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { jsPDF } from "jspdf";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  FolderKanban,
  HelpCircle,
  Printer,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/common/PageHeader";
import {
  AuthorityBadge,
  DemoBadge,
  DocStatusBadge,
  DocTypeBadge,
} from "@/components/common/DocTypeBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import { JsonViewer } from "@/components/common/JsonViewer";
import { ErrorState } from "@/components/common/ErrorState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatDate, formatDuration } from "@/utils/format";
import { DECISION_LABELS, MAX_EVIDENCE_ITEMS } from "@/types";
import { cn } from "@/lib/utils";

export function ResultsView({ caseId }: { caseId: string }) {
  const searchParams = useSearchParams();
  const runIdParam = searchParams.get("runId");

  const { hydrated, getCaseById, getRunsForCase, settings } = useApp();

  const decodedId = decodeURIComponent(caseId);
  const caseData = getCaseById(decodedId);
  const runs = useMemo(
    () => getRunsForCase(decodedId),
    [getRunsForCase, decodedId]
  );

  const selectedRun = useMemo(() => {
    if (runIdParam) {
      return runs.find((r) => r.run_id === runIdParam) ?? runs[0];
    }
    return runs[0];
  }, [runs, runIdParam]);

  if (!hydrated) return <LoadingState rows={5} />;

  if (!selectedRun) {
    return (
      <div className="space-y-6 animate-fade-in">
        <PageHeader
          title={`Results — ${decodedId}`}
          description="View verified eligibility decisions, cited evidence documents, validation status, and raw JSON."
        />
        <EmptyState
          icon={FolderKanban}
          title="No analysis results yet"
          description={`Case "${decodedId}" has not been analyzed against the backend yet.`}
          action={
            caseData ? (
              <Button asChild>
                <Link href={`/analysis/${encodeURIComponent(decodedId)}`}>
                  <RefreshCw className="h-4 w-4" />
                  Run Analysis
                </Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href="/cases">Back to All Cases</Link>
              </Button>
            )
          }
        />
      </div>
    );
  }

  const rawObj =
    selectedRun.raw_response !== undefined
      ? selectedRun.raw_response
      : selectedRun.response;
  const isValid = Boolean(selectedRun.validation?.valid);
  const validationErrors = selectedRun.validation?.errors ?? [];

  // Safely read fields strictly from backend output without repairing
  const rawRecord =
    rawObj && typeof rawObj === "object" && !Array.isArray(rawObj)
      ? (rawObj as Record<string, unknown>)
      : null;

  const decisionValue =
    selectedRun.response?.decision ??
    (typeof rawRecord?.decision === "string" ? rawRecord.decision : undefined);

  const evidenceIds: string[] = Array.isArray(selectedRun.response?.evidence)
    ? selectedRun.response.evidence
    : Array.isArray(rawRecord?.evidence)
      ? (rawRecord.evidence as unknown[]).map((v) => String(v))
      : [];

  const explanationsMap =
    selectedRun.response?.explanations ??
    (rawRecord?.explanations &&
    typeof rawRecord.explanations === "object" &&
    !Array.isArray(rawRecord.explanations)
      ? (rawRecord.explanations as Record<string, string>)
      : undefined);

  const docMap = new Map(
    (caseData?.documents ?? []).map((doc) => [doc.id, doc])
  );
  const requestDocMap = new Map(
    selectedRun.request.documents.map((d) => [d.id, d.text])
  );

  const bannerConfig =
    decisionValue === "eligible"
      ? {
          label: DECISION_LABELS.eligible,
          icon: CheckCircle2,
          classes:
            "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100",
          iconClass: "text-emerald-600 dark:text-emerald-400",
        }
      : decisionValue === "ineligible"
        ? {
            label: DECISION_LABELS.ineligible,
            icon: XCircle,
            classes:
              "border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100",
            iconClass: "text-rose-600 dark:text-rose-400",
          }
        : decisionValue === "insufficient_info"
          ? {
              label: DECISION_LABELS.insufficient_info,
              icon: HelpCircle,
              classes:
                "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100",
              iconClass: "text-amber-600 dark:text-amber-400",
            }
          : {
              label: selectedRun.error
                ? "ANALYSIS ERROR"
                : `UNKNOWN DECISION: ${String(decisionValue ?? "MISSING")}`,
              icon: ShieldAlert,
              classes:
                "border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100",
              iconClass: "text-rose-600 dark:text-rose-400",
            };

  const BannerIcon = bannerConfig.icon;

  const handleExportPdf = () => {
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 42;
    let y = margin;
    const lineHeight = 15;
    const pageWidth = pdf.internal.pageSize.getWidth();
    const maxWidth = pageWidth - margin * 2;

    const writeWrapped = (text: string, size = 10, bold = false) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(size);
      const lines = pdf.splitTextToSize(text, maxWidth) as string[];
      for (const line of lines) {
        if (y > pdf.internal.pageSize.getHeight() - margin) {
          pdf.addPage();
          y = margin;
        }
        pdf.text(line, margin, y);
        y += lineHeight;
      }
    };

    writeWrapped("CONTEXT WAR — Eligibility Verification Report", 16, true);
    y += 4;
    writeWrapped(`Case ID: ${selectedRun.case_id}`, 10, true);
    if (selectedRun.case_snapshot) {
      writeWrapped(
        `Student: ${selectedRun.case_snapshot.student_name} | Company: ${selectedRun.case_snapshot.company_name} | Drive: ${selectedRun.case_snapshot.drive_name}`,
        10
      );
    }
    writeWrapped(`Run ID: ${selectedRun.run_id}`, 9);
    writeWrapped(
      `Analyzed At: ${formatDate(selectedRun.started_at, "iso")} | Duration: ${formatDuration(selectedRun.duration_ms)}`,
      9
    );
    writeWrapped(`Validation Status: ${isValid ? "VALID" : "INVALID"}`, 10, true);
    y += 6;
    writeWrapped(`DECISION: ${bannerConfig.label}`, 13, true);
    writeWrapped(`Evidence Count: ${evidenceIds.length} / ${MAX_EVIDENCE_ITEMS}`, 10, true);
    writeWrapped(`Evidence IDs: ${evidenceIds.join(", ") || "None"}`, 10);
    y += 6;

    writeWrapped("Question:", 10, true);
    writeWrapped(selectedRun.request.question, 10);
    y += 8;

    writeWrapped("Evidence Documents:", 11, true);
    for (const evId of evidenceIds) {
      const doc = docMap.get(evId);
      const exp = explanationsMap?.[evId];
      y += 4;
      writeWrapped(
        `${evId}${doc ? ` — ${doc.title} [${doc.type}, ${doc.status}]` : ""}`,
        10,
        true
      );
      if (doc) {
        writeWrapped(doc.content, 9);
      } else if (requestDocMap.has(evId)) {
        writeWrapped(requestDocMap.get(evId) ?? "", 9);
      }
      writeWrapped(
        exp ? `Explanation: ${exp}` : "Explanation: No explanation supplied by backend",
        9
      );
    }

    pdf.save(`context-war-${selectedRun.case_id}-${selectedRun.run_id}.pdf`);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto animate-fade-in">
      <div className="flex items-center gap-2 text-xs text-muted-foreground no-print">
        <Link href="/cases" className="hover:text-foreground inline-flex items-center gap-1">
          <ArrowLeft className="h-3.5 w-3.5" />
          All Cases
        </Link>
        <span>/</span>
        <Link
          href={`/cases/${encodeURIComponent(decodedId)}`}
          className="font-mono hover:text-foreground"
        >
          {decodedId}
        </Link>
        <span>/</span>
        <span className="text-foreground">Results</span>
      </div>

      <PageHeader
        title="Verification Results"
        description={
          selectedRun.case_snapshot
            ? `${selectedRun.case_snapshot.student_name} · ${selectedRun.case_snapshot.company_name} · ${selectedRun.case_snapshot.drive_name}`
            : `Case ${selectedRun.case_id}`
        }
        badge={
          <>
            <Badge
              variant={isValid ? "success" : "danger"}
              className="uppercase"
            >
              {isValid ? "VALID" : "INVALID"}
            </Badge>
            {(caseData?.is_demo || selectedRun.case_snapshot?.is_demo) && (
              <DemoBadge />
            )}
          </>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="no-print">
              <Link href={`/cases/${encodeURIComponent(decodedId)}`}>
                View Case
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/documents?search=${encodeURIComponent(decodedId)}`}>
                View Documents
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href={`/analysis/${encodeURIComponent(decodedId)}`}>
                <RefreshCw className="h-3.5 w-3.5" />
                Reanalyze
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportPdf}>
              <Download className="h-3.5 w-3.5" />
              Export PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
          </>
        }
      />

      {/* Decision Banner */}
      <div
        className={cn(
          "rounded-xl border-2 p-6 print-card",
          bannerConfig.classes
        )}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <BannerIcon
              className={cn("h-10 w-10 shrink-0", bannerConfig.iconClass)}
              aria-hidden="true"
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest opacity-75">
                Backend Eligibility Decision
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">
                {bannerConfig.label}
              </h2>
              <p className="mt-1 text-xs opacity-80">
                Case <span className="font-mono font-semibold">{selectedRun.case_id}</span>{" "}
                · Evidence count 
                <span className="font-semibold">
                  {evidenceIds.length} / {MAX_EVIDENCE_ITEMS}
                </span>
              </p>
            </div>
          </div>

          <div className="text-xs space-y-1 sm:text-right opacity-85">
            <p>
              <span className="font-semibold">Analyzed:</span>{" "}
              {formatDate(selectedRun.started_at, settings.preferences.dateFormat)}
            </p>
            <p>
              <span className="font-semibold">Duration:</span>{" "}
              {formatDuration(selectedRun.duration_ms)}
            </p>
            <p className="font-mono text-[11px]">Run ID: {selectedRun.run_id}</p>
          </div>
        </div>
      </div>

      {/* Validation Errors */}
      {!isValid && (
        <Alert variant="destructive" className="print-card">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Response Validation Failed (INVALID)</AlertTitle>
          <AlertDescription className="space-y-1.5">
            {selectedRun.error && (
              <p className="text-xs font-medium">
                [{selectedRun.error.type}] {selectedRun.error.message}
              </p>
            )}
            {validationErrors.length > 0 && (
              <ul className="list-disc pl-4 space-y-0.5 text-xs">
                {validationErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
            <p className="text-[11px] opacity-80">
              CONTEXT WAR does not silently repair invalid backend responses.
              Inspect the raw JSON below.
            </p>
          </AlertDescription>
        </Alert>
      )}

      {/* Non-validation network/http error */}
      {selectedRun.error && selectedRun.error.type !== "invalid_response" && (
        <ErrorState
          title="Backend call failed"
          errorType={selectedRun.error.type}
          message={selectedRun.error.message}
        />
      )}

      {/* Evidence Overview & Question */}
      <Card className="print-card">
        <CardHeader className="pb-3">
          <CardTitle>Submitted Question & Cited Evidence IDs</CardTitle>
          <CardDescription>
            evidence count {evidenceIds.length} / {MAX_EVIDENCE_ITEMS}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="rounded-md border bg-muted/30 p-3.5 text-sm text-foreground">
            {selectedRun.request.question}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground mr-1">
              Evidence IDs:
            </span>
            {evidenceIds.length === 0 ? (
              <span className="text-xs text-muted-foreground">None returned</span>
            ) : (
              evidenceIds.map((id, idx) => (
                <Badge key={`${id}-${idx}`} variant="default" className="font-mono">
                  {id}
                </Badge>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Evidence Document Cards */}
      {evidenceIds.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <FileText className="h-4 w-4 text-navy-700 dark:text-navy-300" />
            Evidence Documents ({evidenceIds.length})
          </h3>

          {evidenceIds.map((evId, idx) => {
            const doc = docMap.get(evId);
            const fallbackText = requestDocMap.get(evId);
            const explanation =
              explanationsMap && typeof explanationsMap[evId] === "string"
                ? explanationsMap[evId]
                : undefined;

            return (
              <Card key={`${evId}-${idx}`} className="print-card">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/60 px-2 py-0.5 rounded">
                      {evId}
                    </span>
                    <CardTitle className="text-sm">
                      {doc ? doc.title : "Document not found in current case"}
                    </CardTitle>
                    {doc && (
                      <>
                        <DocTypeBadge type={doc.type} />
                        <AuthorityBadge level={doc.authority_level} />
                        <DocStatusBadge status={doc.status} />
                      </>
                    )}
                    {!doc && !fallbackText && (
                      <Badge variant="danger">Unknown ID</Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="rounded-md border bg-muted/25 p-3 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-foreground">
                    {doc
                      ? doc.content
                      : fallbackText ??
                        "This ID was not present in the submitted request payload."}
                  </div>

                  <div className="rounded-md border border-navy-100 bg-navy-50/40 dark:border-navy-800 dark:bg-navy-900/30 px-3 py-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Backend Explanation
                    </p>
                    <p className="mt-0.5 text-xs text-foreground">
                      {explanation
                        ? explanation
                        : "No explanation supplied by backend"}
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Raw JSON Viewer */}
      <div className="space-y-2 no-print">
        <h3 className="text-base font-semibold text-foreground">
          Raw Backend Response (JSON)
        </h3>
        <JsonViewer
          data={rawObj ?? selectedRun.raw_text ?? selectedRun.error ?? {}}
          title={`Response — ${selectedRun.run_id}`}
          maxHeightClass="max-h-96"
        />
      </div>

      {/* Previous Runs Switcher */}
      {runs.length > 1 && (
        <Card className="no-print">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Other Runs for {decodedId} ({runs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {runs.map((r) => (
              <Button
                key={r.run_id}
                asChild
                size="sm"
                variant={r.run_id === selectedRun.run_id ? "default" : "outline"}
                className="text-xs"
              >
                <Link
                  href={`/results/${encodeURIComponent(decodedId)}?runId=${encodeURIComponent(r.run_id)}`}
                >
                  {formatDate(r.started_at, "short")} · 
                  {r.response?.decision
                    ? r.response.decision.toUpperCase()
                    : r.error?.type ?? "ERROR"}
                </Link>
              </Button>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
