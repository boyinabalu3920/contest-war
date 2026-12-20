import type { ActivityLog, AnalysisRun, Case, CaseDraft, Document, TestResult } from "@prisma/client";

type CaseWithDocs = Case & { documents: Document[] };

export function docToDto(doc: Document) {
  return {
    id: doc.docId,
    title: doc.title,
    type: doc.type,
    content: doc.content,
    authority_level: doc.authorityLevel,
    status: doc.status,
    ...(doc.correctsDocumentId ? { corrects_document_id: doc.correctsDocumentId } : {}),
    ...(doc.relatedDocumentId ? { related_document_id: doc.relatedDocumentId } : {}),
    ...(doc.filePath ? { file_path: doc.filePath, original_name: doc.originalName ?? undefined, mime_type: doc.mimeType ?? undefined, size_bytes: doc.sizeBytes ?? undefined } : {}),
    version: doc.version,
  };
}

export function caseToDto(record: CaseWithDocs) {
  return {
    case_id: record.caseId,
    student_name: record.studentName,
    company_name: record.companyName,
    drive_name: record.driveName,
    question: record.question,
    documents: record.documents.map(docToDto),
    created_at: record.createdAt.toISOString(),
    updated_at: record.updatedAt.toISOString(),
    ...(record.isDemo ? { is_demo: true } : {}),
  };
}

export function runToDto(run: AnalysisRun) {
  const asObject = (value: unknown): Record<string, unknown> | undefined =>
    value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  return {
    run_id: run.runId,
    case_id: run.caseId,
    status: run.status,
    case_snapshot: asObject(run.caseSnapshot),
    request: asObject(run.request) ?? { case_id: run.caseId, question: "", documents: [] },
    response: asObject(run.response),
    raw_response: run.rawResponse,
    raw_text: run.rawText ?? undefined,
    validation: asObject(run.validation),
    error: asObject(run.error),
    started_at: run.startedAt.toISOString(),
    ...(run.finishedAt ? { finished_at: run.finishedAt.toISOString() } : {}),
    ...(run.durationMs !== null ? { duration_ms: run.durationMs } : {}),
    retry_count: run.retryCount,
  };
}

export function activityToDto(event: ActivityLog) {
  return {
    id: event.eventId,
    type: event.type,
    title: event.title,
    description: event.description,
    ...(event.href ? { href: event.href } : {}),
    timestamp: event.timestamp.toISOString(),
    read: event.read,
  };
}

export function draftToDto(draft: CaseDraft) {
  const payload = draft.payload as Record<string, unknown>;
  return {
    step: draft.step,
    case_id: typeof payload.case_id === "string" ? payload.case_id : draft.caseId,
    student_name: typeof payload.student_name === "string" ? payload.student_name : "",
    company_name: typeof payload.company_name === "string" ? payload.company_name : "",
    drive_name: typeof payload.drive_name === "string" ? payload.drive_name : "",
    question: typeof payload.question === "string" ? payload.question : "",
    documents: Array.isArray(payload.documents) ? payload.documents : [],
    saved_at: draft.savedAt.toISOString(),
  };
}

export function testResultToDto(result: TestResult) {
  return {
    testId: result.testId,
    status: result.status,
    ...(result.result && typeof result.result === "object" && !Array.isArray(result.result)
      ? (result.result as Record<string, unknown>)
      : {}),
    executedAt: result.executedAt?.toISOString(),
    updatedAt: result.updatedAt.toISOString(),
  };
}
