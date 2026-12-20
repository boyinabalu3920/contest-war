import { z } from "zod";
import { type Case, type Doc, MAX_DOCUMENTS_PER_CASE } from "@/types";

export const docTypeSchema = z.enum([
  "final_policy",
  "draft_policy",
  "official_record",
  "official_correction",
  "unofficial_message",
  "other",
]);

export const authorityLevelSchema = z.enum(["high", "medium", "low"]);
export const docStatusSchema = z.enum(["active", "superseded"]);

export const caseDetailsSchema = z.object({
  case_id: z
    .string()
    .trim()
    .min(2, "Case ID must be at least 2 characters")
    .max(64, "Case ID must be 64 characters or fewer")
    .regex(/^[A-Za-z0-9._-]+$/, "Use only letters, numbers, dots, dashes, or underscores"),
  student_name: z.string().trim().min(2, "Student name is required").max(120),
  company_name: z.string().trim().min(2, "Placement company is required").max(120),
  drive_name: z.string().trim().min(2, "Drive name is required").max(120),
  question: z
    .string()
    .trim()
    .min(10, "Eligibility question must be at least 10 characters")
    .max(1000),
});

export const docSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, "Document ID is required")
      .max(32, "Document ID must be 32 characters or fewer")
      .regex(/^[A-Za-z0-9._-]+$/, "Use only letters, numbers, dots, dashes, or underscores"),
    title: z.string().trim().min(2, "Title is required").max(160),
    type: docTypeSchema,
    content: z.string().trim().min(5, "Content must be at least 5 characters"),
    authority_level: authorityLevelSchema,
    status: docStatusSchema,
    related_document_id: z.string().trim().optional(),
    corrects_document_id: z.string().trim().optional(),
  })
  .refine(
    (doc) =>
      !doc.corrects_document_id || doc.corrects_document_id !== doc.id,
    {
      message: "A document cannot correct itself",
      path: ["corrects_document_id"],
    }
  );

export type CaseDetailsInput = z.infer<typeof caseDetailsSchema>;
export type DocInput = z.infer<typeof docSchema>;

export interface CaseWarning {
  code: "no_policy" | "duplicate_content" | "dangling_correction" | "dangling_related";
  message: string;
  docIds?: string[];
}

export function getCaseWarnings(documents: Doc[]): CaseWarning[] {
  const warnings: CaseWarning[] = [];
  const docIdSet = new Set(documents.map((d) => d.id.trim()));

  const hasPolicy = documents.some(
    (d) => d.type === "final_policy" || d.type === "draft_policy"
  );
  if (documents.length > 0 && !hasPolicy) {
    warnings.push({
      code: "no_policy",
      message:
        "No policy document (Final Policy or Draft Policy) is attached to this case.",
    });
  }

  const contentMap = new Map<string, string[]>();
  for (const doc of documents) {
    const normalized = doc.content.trim().toLowerCase().replace(/\s+/g, " ");
    if (!normalized) continue;
    const list = contentMap.get(normalized) ?? [];
    list.push(doc.id);
    contentMap.set(normalized, list);
  }
  for (const [, ids] of contentMap) {
    if (ids.length > 1) {
      warnings.push({
        code: "duplicate_content",
        message: `Documents ${ids.join(", ")} have identical content.`,
        docIds: ids,
      });
    }
  }

  for (const doc of documents) {
    if (
      doc.corrects_document_id &&
      doc.corrects_document_id.trim() !== "" &&
      !docIdSet.has(doc.corrects_document_id.trim())
    ) {
      warnings.push({
        code: "dangling_correction",
        message: `Document ${doc.id} references missing corrected document "${doc.corrects_document_id}".`,
        docIds: [doc.id],
      });
    }
    if (
      doc.related_document_id &&
      doc.related_document_id.trim() !== "" &&
      !docIdSet.has(doc.related_document_id.trim())
    ) {
      warnings.push({
        code: "dangling_related",
        message: `Document ${doc.id} references missing related document "${doc.related_document_id}".`,
        docIds: [doc.id],
      });
    }
  }

  return warnings;
}

export interface PreflightCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export function getPreflightChecks(caseData: Case): PreflightCheck[] {
  const hasQuestion = caseData.question.trim().length > 0;
  const docCount = caseData.documents.length;
  const validCount = docCount >= 1 && docCount <= MAX_DOCUMENTS_PER_CASE;

  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const doc of caseData.documents) {
    const id = doc.id.trim();
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  const uniqueIds = duplicates.length === 0;

  const invalidCorrections: string[] = [];
  for (const doc of caseData.documents) {
    if (!doc.corrects_document_id) continue;
    const target = doc.corrects_document_id.trim();
    if (target === doc.id.trim() || !seen.has(target)) {
      invalidCorrections.push(`${doc.id} → ${target}`);
    }
  }

  return [
    {
      id: "question",
      label: "Eligibility question provided",
      passed: hasQuestion,
      detail: hasQuestion ? "Ready" : "Add an eligibility question before analyzing.",
    },
    {
      id: "count",
      label: `Document count (1 to ${MAX_DOCUMENTS_PER_CASE})`,
      passed: validCount,
      detail: `${docCount} / ${MAX_DOCUMENTS_PER_CASE} documents attached`,
    },
    {
      id: "unique_ids",
      label: "All document IDs are unique",
      passed: uniqueIds,
      detail: uniqueIds
        ? "No duplicate IDs detected"
        : `Duplicate IDs: ${Array.from(new Set(duplicates)).join(", ")}`,
    },
    {
      id: "corrections",
      label: "Correction references are valid",
      passed: invalidCorrections.length === 0,
      detail:
        invalidCorrections.length === 0
          ? "All correction links resolve"
          : `Unresolved or self-referencing: ${invalidCorrections.join(", ")}`,
    },
  ];
}
