import {
  type AnalysisRequest,
  type Case,
  type Doc,
  DOC_TYPE_HEADER,
} from "@/types";

export function formatDocumentText(doc: Doc): string {
  const typeTag = DOC_TYPE_HEADER[doc.type] ?? "OTHER";
  const parts: string[] = [
    `[TYPE: ${typeTag}]`,
    `[AUTHORITY: ${doc.authority_level}]`,
    `[STATUS: ${doc.status}]`,
  ];

  if (doc.corrects_document_id && doc.corrects_document_id.trim().length > 0) {
    parts.push(`[CORRECTS: ${doc.corrects_document_id.trim()}]`);
  }

  parts.push(`Title: ${doc.title.trim()}`);
  parts.push(`Content: ${doc.content.trim()}`);

  return parts.join(" ");
}

export function buildAnalysisRequest(caseData: Case): AnalysisRequest {
  return {
    case_id: caseData.case_id.trim(),
    question: caseData.question.trim(),
    documents: caseData.documents.map((doc) => ({
      id: doc.id.trim(),
      text: formatDocumentText(doc),
    })),
  };
}
