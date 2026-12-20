"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Copy,
  Edit3,
  FileText,
  FolderKanban,
  GitBranch,
  History,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/common/PageHeader";
import { DecisionBadge } from "@/components/common/DecisionBadge";
import {
  AuthorityBadge,
  DemoBadge,
  DocStatusBadge,
  DocTypeBadge,
} from "@/components/common/DocTypeBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { CaseFormWizard } from "./CaseFormWizard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatDate, formatDuration } from "@/utils/format";
import { getCaseWarnings } from "@/utils/validation";

export function CaseDetailView({ caseId }: { caseId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEditing = searchParams.get("edit") === "true";

  const {
    hydrated,
    getCaseById,
    getRunsForCase,
    getLatestDecisionForCase,
    deleteCase,
    duplicateCase,
    settings,
  } = useApp();

  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!hydrated) return <LoadingState rows={4} />;

  const decodedId = decodeURIComponent(caseId);
  const caseData = getCaseById(decodedId);

  if (!caseData) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Case not found"
        description={`No case with ID "${decodedId}" exists in local storage.`}
        action={
          <Button asChild>
            <Link href="/cases">Back to All Cases</Link>
          </Button>
        }
      />
    );
  }

  if (isEditing) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/cases/${encodeURIComponent(caseData.case_id)}`}>
            <ArrowLeft className="h-4 w-4" />
            Cancel Edit & View Case
          </Link>
        </Button>
        <CaseFormWizard initialCase={caseData} />
      </div>
    );
  }

  const runs = getRunsForCase(caseData.case_id);
  const latestDecision = getLatestDecisionForCase(caseData.case_id);
  const warnings = getCaseWarnings(caseData.documents);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link href="/cases" className="hover:text-foreground inline-flex items-center gap-1">
          <ArrowLeft className="h-3.5 w-3.5" />
          All Cases
        </Link>
        <span>/</span>
        <span className="font-mono text-foreground">{caseData.case_id}</span>
      </div>

      <PageHeader
        title={`${caseData.student_name} — ${caseData.company_name}`}
        description={caseData.drive_name}
        badge={
          <>
            <span className="font-mono text-xs rounded border bg-muted px-2 py-0.5">
              {caseData.case_id}
            </span>
            <DecisionBadge decision={latestDecision} />
            {caseData.is_demo && <DemoBadge />}
          </>
        }
        actions={
          <>
            <Button asChild>
              <Link href={`/analysis/${encodeURIComponent(caseData.case_id)}`}>
                <Sparkles className="h-4 w-4" />
                Analyze Eligibility
              </Link>
            </Button>
            {runs.length > 0 && (
              <Button asChild variant="outline">
                <Link href={`/results/${encodeURIComponent(caseData.case_id)}`}>
                  View Results
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={`/cases/${encodeURIComponent(caseData.case_id)}?edit=true`}>
                <Edit3 className="h-4 w-4" />
                Edit
              </Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const copy = duplicateCase(caseData.case_id);
                if (copy) {
                  router.push(`/cases/${encodeURIComponent(copy.case_id)}`);
                }
              }}
            >
              <Copy className="h-4 w-4" />
              Duplicate
            </Button>
            <Button
              variant="outline"
              onClick={() => setConfirmDelete(true)}
              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          </>
        }
      />

      {warnings.length > 0 && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Case Warnings ({warnings.length})</AlertTitle>
          <AlertDescription>
            <ul className="mt-1 list-disc pl-4 space-y-0.5 text-xs">
              {warnings.map((w, idx) => (
                <li key={idx}>{w.message}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {/* Summary Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Eligibility Question</CardTitle>
            <CardDescription>
              Exact question submitted to the verification backend.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="rounded-md border bg-muted/30 p-4 text-sm leading-relaxed text-foreground">
              {caseData.question}
            </p>
            <div className="grid gap-4 sm:grid-cols-3 text-xs pt-2">
              <div>
                <p className="text-muted-foreground">Created</p>
                <p className="font-medium text-foreground mt-0.5">
                  {formatDate(caseData.created_at, settings.preferences.dateFormat)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Last Updated</p>
                <p className="font-medium text-foreground mt-0.5">
                  {formatDate(caseData.updated_at, settings.preferences.dateFormat)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Documents Attached</p>
                <p className="font-medium text-foreground mt-0.5">
                  {caseData.documents.length} / 30
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-navy-700 dark:text-navy-300" />
              Analysis Runs ({runs.length})
            </CardTitle>
            <CardDescription>
              Recent backend executions for this case.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {runs.length === 0 ? (
              <p className="py-4 text-xs text-muted-foreground">
                No analysis runs yet. Click &ldquo;Analyze Eligibility&rdquo; to
                send this case to your n8n backend.
              </p>
            ) : (
              <div className="space-y-2.5">
                {runs.slice(0, 5).map((r) => (
                  <Link
                    key={r.run_id}
                    href={`/results/${encodeURIComponent(caseData.case_id)}?runId=${encodeURIComponent(r.run_id)}`}
                    className="block rounded-md border p-2.5 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {r.error ? (
                        <Badge variant="danger">
                          {r.error.type === "invalid_response"
                            ? "INVALID"
                            : "ERROR"}
                        </Badge>
                      ) : (
                        <DecisionBadge decision={r.response?.decision} />
                      )}
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {formatDuration(r.duration_ms)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {formatDate(r.started_at, settings.preferences.dateFormat)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Documents List */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-navy-700 dark:text-navy-300" />
                Attached Documents ({caseData.documents.length})
              </CardTitle>
              <CardDescription>
                Superseded records remain stored and sendable for auditability.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/documents?search=${encodeURIComponent(caseData.case_id)}`}>
                Open in Document Management
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {caseData.documents.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">
              No documents attached to this case yet.
            </p>
          ) : (
            <div className="space-y-3">
              {caseData.documents.map((doc) => {
                const correctedBy = caseData.documents.filter(
                  (d) => d.corrects_document_id === doc.id
                );
                return (
                  <div
                    key={doc.id}
                    className={`rounded-lg border p-4 space-y-2 ${
                      doc.status === "superseded"
                        ? "bg-amber-50/40 border-amber-200/80 dark:bg-amber-950/15 dark:border-amber-900/50"
                        : "bg-card"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/60 px-2 py-0.5 rounded">
                        {doc.id}
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {doc.title}
                      </span>
                      <DocTypeBadge type={doc.type} />
                      <AuthorityBadge level={doc.authority_level} />
                      <DocStatusBadge status={doc.status} />
                    </div>

                    {(doc.corrects_document_id || correctedBy.length > 0 || doc.related_document_id) && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <GitBranch className="h-3.5 w-3.5" />
                        {doc.corrects_document_id && (
                          <span>
                            Corrects{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {doc.corrects_document_id}
                            </span>
                          </span>
                        )}
                        {correctedBy.length > 0 && (
                          <span>
                            Superseded/corrected by{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {correctedBy.map((c) => c.id).join(", ")}
                            </span>
                          </span>
                        )}
                        {doc.related_document_id && (
                          <span>
                            Related to{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {doc.related_document_id}
                            </span>
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                      {doc.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete case?"
        description={`This will permanently remove "${caseData.case_id}" from local storage.`}
        confirmLabel="Delete Case"
        onConfirm={() => {
          try {
            deleteCase(caseData.case_id);
            router.push("/cases");
          } catch {
            // Error toast shown by context; keep user on the page.
          }
        }}
      />
    </div>
  );
}
