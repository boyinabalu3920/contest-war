import { z } from "zod";

export const docTypeSchema = z.enum([
  "final_policy",
  "draft_policy",
  "official_record",
  "official_correction",
  "unofficial_message",
  "other",
]);
export const authoritySchema = z.enum(["high", "medium", "low"]);
export const docStatusSchema = z.enum(["active", "superseded"]);
export const decisionSchema = z.enum(["eligible", "ineligible", "insufficient_info"]);

export const docSchema = z.object({
  id: z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9._-]+$/),
  title: z.string().trim().min(2).max(160),
  type: docTypeSchema,
  content: z.string().min(1).max(200_000),
  authority_level: authoritySchema,
  status: docStatusSchema,
  corrects_document_id: z.string().trim().max(32).optional().nullable(),
  related_document_id: z.string().trim().max(32).optional().nullable(),
});

export const caseSchema = z.object({
  case_id: z.string().trim().min(2).max(64).regex(/^[A-Za-z0-9._-]+$/),
  student_name: z.string().trim().min(2).max(120),
  company_name: z.string().trim().min(2).max(120),
  drive_name: z.string().trim().min(2).max(120),
  question: z.string().trim().min(10).max(1000),
  documents: z.array(docSchema).max(30).default([]),
  is_demo: z.boolean().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const caseUpdateSchema = caseSchema.partial().extend({ documents: z.array(docSchema).max(30).optional() });

export const analysisRequestSchema = z.object({
  case_id: z.string().trim().min(2).max(64).regex(/^[A-Za-z0-9._-]+$/),
  question: z.string().trim().min(10).max(1000),
  documents: z.array(
    z.object({
      id: z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9._-]+$/),
      text: z.string().min(1).max(20_000),
    })
  ).min(1).max(30),
});

export const analysisResponseSchema = z.object({
  decision: decisionSchema,
  evidence: z.array(z.string()).min(1).max(5),
  explanations: z.record(z.string()).optional(),
});

export const settingsSchema = z.object({
  profile: z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email(),
    role: z.string().trim().max(120),
  }),
  preferences: z.object({
    theme: z.enum(["light", "dark"]),
    tableDensity: z.enum(["comfortable", "compact"]),
    dateFormat: z.enum(["short", "relative", "iso"]),
  }),
  integration: z.object({ n8nConfigured: z.boolean().optional() }).optional(),
});

export const draftSchema = z.object({
  step: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  case_id: z.string(),
  student_name: z.string(),
  company_name: z.string(),
  drive_name: z.string(),
  question: z.string(),
  documents: z.array(docSchema),
  saved_at: z.string(),
});

export const activitySchema = z.object({
  id: z.string().min(1).optional(),
  type: z.enum([
    "case_created", "case_updated", "case_deleted", "case_duplicated",
    "document_updated", "document_deleted", "document_uploaded",
    "analysis_completed", "analysis_failed", "analysis_invalid",
    "demo_loaded", "demo_cleared", "data_imported", "data_exported",
    "settings_updated", "app_reset", "migration_completed",
  ]),
  title: z.string().min(1),
  description: z.string().default(""),
  href: z.string().optional(),
  timestamp: z.string().optional(),
  read: z.boolean().optional(),
});

export const testResultSchema = z.object({
  testId: z.string().min(1),
  status: z.enum(["NOT_RUN", "RUNNING", "PASS", "FAIL", "ERROR"]),
  executedAt: z.string().optional(),
  result: z.record(z.unknown()).default({}),
});

export const ruleSchema = z.object({
  code: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(1),
  badge: z.string().optional(),
  category: z.string().optional(),
  version: z.number().int().positive().optional(),
  active: z.boolean().optional(),
  payload: z.record(z.unknown()).optional(),
});

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(2).max(120),
  role: z.enum(["ADMIN", "REVIEWER", "VIEWER"]).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const idParamSchema = z.object({ id: z.string().min(1) });

export const listQuerySchema = z.object({
  search: z.string().optional(),
  company: z.string().optional(),
  status: z.string().optional(),
  sort: z.enum(["created_at", "updated_at", "case_id", "student_name", "company_name"]).optional(),
  order: z.enum(["asc", "desc"]).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(200).optional(),
});

export const migrationSchema = z.object({
  cases: z.array(z.record(z.unknown())).optional(),
  runs: z.array(z.record(z.unknown())).optional(),
  activity: z.array(z.record(z.unknown())).optional(),
  settings: z.record(z.unknown()).optional(),
  draft: z.record(z.unknown()).nullable().optional(),
  test_results: z.record(z.unknown()).optional(),
});

export const exportImportSchema = z.object({
  mode: z.enum(["replace", "merge"]).default("merge"),
  cases: z.array(caseSchema).optional(),
  runs: z.array(z.record(z.unknown())).optional(),
  activity: z.array(activitySchema).optional(),
  settings: settingsSchema.optional(),
  drafts: z.array(draftSchema).optional(),
  // Export returns a keyed object; import also accepts the legacy array form.
  test_results: z.union([z.array(z.record(z.unknown())), z.record(z.unknown())]).optional(),
  verification_rules: z.array(ruleSchema).optional(),
});
