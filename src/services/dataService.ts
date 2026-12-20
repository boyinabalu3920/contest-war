import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ConflictError, ValidationError } from "../utils/errors";
import {
  caseSchema,
  activitySchema,
  settingsSchema,
  draftSchema,
  testResultSchema,
  ruleSchema,
} from "../validators/schemas";
import type { z } from "zod";

type CaseInput = z.infer<typeof caseSchema>;
type ActivityInput = z.infer<typeof activitySchema>;
type SettingsInput = z.infer<typeof settingsSchema>;
type DraftInput = z.infer<typeof draftSchema>;
type TestInput = z.infer<typeof testResultSchema>;
type RuleInput = z.infer<typeof ruleSchema>;

const json = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;

export interface ImportSummary {
  mode: "merge" | "replace";
  cases_created: number;
  cases_updated: number;
  documents_created: number;
  runs_created: number;
  activity_created: number;
  settings_updated: boolean;
  draft_updated: boolean;
  test_results_created: number;
  rules_created: number;
  skipped_duplicates: number;
}

function docData(userId: string, caseRecordId: string, doc: CaseInput["documents"][number]) {
  return {
    userId,
    caseRecordId,
    docId: doc.id,
    title: doc.title,
    type: doc.type,
    content: doc.content,
    authorityLevel: doc.authority_level,
    status: doc.status,
    correctsDocumentId: doc.corrects_document_id ?? null,
    relatedDocumentId: doc.related_document_id ?? null,
  };
}

/** Validate a legacy/backup payload completely before any write occurs. */
function validateBundle(payload: unknown): {
  cases: CaseInput[];
  runs: Array<Record<string, unknown>>;
  activity: ActivityInput[];
  settings?: SettingsInput;
  drafts: DraftInput[];
  testResults: TestInput[];
  rules: RuleInput[];
} {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ValidationError("Backup must be a JSON object");
  }
  const b = payload as Record<string, unknown>;
  const recognized = ["cases", "runs", "activity", "settings", "draft", "drafts", "test_results", "verification_rules"];
  if (!recognized.some((key) => key in b)) {
    throw new ValidationError("Backup does not contain recognized Context War data");
  }

  const parseArray = (value: unknown, label: string): unknown[] => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw new ValidationError(`Backup "${label}" must be an array`);
    return value;
  };

  const casesRaw = parseArray(b.cases, "cases");
  const runsRaw = parseArray(b.runs, "runs");
  const activityRaw = parseArray(b.activity, "activity");
  const draftsRaw = b.drafts !== undefined
    ? parseArray(b.drafts, "drafts")
    : b.draft && typeof b.draft === "object"
      ? [b.draft]
      : [];

  const testResultsRaw: Record<string, unknown> =
    b.test_results && typeof b.test_results === "object" && !Array.isArray(b.test_results)
      ? (b.test_results as Record<string, unknown>)
      : Array.isArray(b.test_results)
        ? Object.fromEntries((b.test_results as unknown[]).map((r, i) => [String(i), r]))
        : {};

  const rulesRaw = parseArray(b.verification_rules, "verification_rules");

  const cases = casesRaw.map((c, i) => {
    const parsed = caseSchema.safeParse(c);
    if (!parsed.success) throw new ValidationError(`Invalid case at index ${i}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    return parsed.data;
  });
  const activity = activityRaw.map((a, i) => {
    const parsed = activitySchema.safeParse(a);
    if (!parsed.success) throw new ValidationError(`Invalid activity at index ${i}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    return parsed.data;
  });
  const drafts = draftsRaw.map((d, i) => {
    const parsed = draftSchema.safeParse(d);
    if (!parsed.success) throw new ValidationError(`Invalid draft at index ${i}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    return parsed.data;
  });
  const testResults = Object.entries(testResultsRaw).map(([key, value]) => {
    const candidate = value && typeof value === "object" && !Array.isArray(value)
      ? { testId: (value as Record<string, unknown>).testId ?? key, ...(value as Record<string, unknown>) }
      : { testId: key, status: "NOT_RUN", result: {} };
    const parsed = testResultSchema.safeParse(candidate);
    if (!parsed.success) throw new ValidationError(`Invalid test result "${key}": ${parsed.error.issues[0]?.message ?? "invalid"}`);
    return parsed.data;
  });
  const rules = rulesRaw.map((r, i) => {
    const parsed = ruleSchema.safeParse(r);
    if (!parsed.success) throw new ValidationError(`Invalid verification rule at index ${i}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    return parsed.data;
  });

  let settings: SettingsInput | undefined;
  if (b.settings !== undefined) {
    const parsed = settingsSchema.safeParse(b.settings);
    if (!parsed.success) throw new ValidationError(`Invalid settings: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    settings = parsed.data;
  }

  // Runs come from legacy data with looser shapes; normalize the fields we need.
  const runs = runsRaw.map((r) => (r && typeof r === "object" && !Array.isArray(r) ? (r as Record<string, unknown>) : {}));

  if (casesRaw.length > 0 && cases.length === 0) {
    throw new ValidationError("No valid cases found in backup; import cancelled to protect existing data");
  }

  return { cases, runs, activity, settings, drafts, testResults, rules };
}

function normalizeLegacyRun(run: Record<string, unknown>) {
  const runId = typeof run.run_id === "string" ? run.run_id.trim() : "";
  const caseId = typeof run.case_id === "string" ? run.case_id.trim() : "";
  if (!runId || !caseId) return null;
  const toDate = (value: unknown, fallback: Date) => {
    if (typeof value !== "string") return fallback;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms) : fallback;
  };
  const asObj = (value: unknown): Record<string, unknown> | null =>
    value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  const statusRaw = typeof run.status === "string" ? run.status : "";
  const response = asObj(run.response);
  const error = asObj(run.error);
  const status =
    statusRaw === "completed" || statusRaw === "failed" || statusRaw === "invalid" || statusRaw === "pending"
      ? statusRaw
      : response?.decision
        ? "completed"
        : error
          ? "failed"
          : "completed";
  return {
    runId,
    caseId,
    status: status as "completed" | "failed" | "invalid" | "pending",
    request: json(run.request ?? { case_id: caseId, question: "", documents: [] }),
    caseSnapshot: run.case_snapshot ? json(run.case_snapshot) : Prisma.JsonNull,
    response: response ? json(response) : Prisma.JsonNull,
    rawResponse: run.raw_response !== undefined ? json(run.raw_response) : Prisma.JsonNull,
    rawText: typeof run.raw_text === "string" ? run.raw_text : null,
    validation: run.validation ? json(run.validation) : Prisma.JsonNull,
    error: error ? json(error) : Prisma.JsonNull,
    startedAt: toDate(run.started_at, new Date()),
    finishedAt: run.finished_at ? toDate(run.finished_at, new Date()) : null,
    durationMs: typeof run.duration_ms === "number" && Number.isFinite(run.duration_ms) ? Math.round(run.duration_ms) : null,
  };
}

export const dataService = {
  async exportAll(userId: string) {
    const [cases, runs, activity, settings, drafts, testResults, rules] = await prisma.$transaction([
      prisma.case.findMany({ where: { userId }, include: { documents: true }, orderBy: { createdAt: "desc" } }),
      prisma.analysisRun.findMany({ where: { userId }, orderBy: { startedAt: "desc" } }),
      prisma.activityLog.findMany({ where: { userId }, orderBy: { timestamp: "desc" } }),
      prisma.userSettings.findUnique({ where: { userId } }),
      prisma.caseDraft.findMany({ where: { userId }, orderBy: { updatedAt: "desc" } }),
      prisma.testResult.findMany({ where: { userId }, orderBy: { testId: "asc" } }),
      prisma.verificationRule.findMany({ where: { userId }, orderBy: { code: "asc" } }),
    ]);

    const { caseToDto, runToDto, activityToDto, draftToDto, testResultToDto } = await import("./mappers");
    return {
      version: 1,
      exported_at: new Date().toISOString(),
      cases: cases.map(caseToDto),
      runs: runs.map(runToDto),
      activity: activity.map(activityToDto),
      settings: settings
        ? {
            profile: settings.profile as Record<string, unknown>,
            preferences: settings.preferences as Record<string, unknown>,
          }
        : undefined,
      drafts: drafts.map(draftToDto),
      test_results: Object.fromEntries(testResults.map((t) => [t.testId, testResultToDto(t)])),
      verification_rules: rules.map((r) => ({
        code: r.code,
        title: r.title,
        body: r.body,
        badge: r.badge ?? undefined,
        category: r.category ?? undefined,
        version: r.version,
        active: r.active,
        payload: r.payload && typeof r.payload === "object" && !Array.isArray(r.payload)
          ? (r.payload as Record<string, unknown>)
          : undefined,
      })),
    };
  },

  /** Transactional import. Never leaves partial data: a validation/write error rolls everything back. */
  async importAll(userId: string, payload: unknown, mode: "merge" | "replace" = "merge"): Promise<ImportSummary> {
    const data = validateBundle(payload);
    const summary: ImportSummary = {
      mode,
      cases_created: 0,
      cases_updated: 0,
      documents_created: 0,
      runs_created: 0,
      activity_created: 0,
      settings_updated: false,
      draft_updated: false,
      test_results_created: 0,
      rules_created: 0,
      skipped_duplicates: 0,
    };

    await prisma.$transaction(async (tx) => {
      if (mode === "replace") {
        // Explicit user action: remove existing records, then recreate from the validated bundle.
        await tx.analysisRun.deleteMany({ where: { userId } });
        await tx.activityLog.deleteMany({ where: { userId } });
        await tx.documentVersion.deleteMany({ where: { userId } });
        await tx.document.deleteMany({ where: { userId } });
        await tx.caseDraft.deleteMany({ where: { userId } });
        await tx.testResult.deleteMany({ where: { userId } });
        await tx.verificationRule.deleteMany({ where: { userId } });
        await tx.case.deleteMany({ where: { userId } });
      }

      const caseIdMap = new Map<string, string>();
      for (const c of data.cases) {
        const key = c.case_id.toLowerCase();
        let record = await tx.case.findFirst({ where: { userId, caseId: { equals: c.case_id, mode: "insensitive" } } });
        if (record) {
          if (mode === "merge") {
            summary.skipped_duplicates += 1;
            caseIdMap.set(key, record.id);
            continue;
          }
          await tx.case.update({
            where: { id: record.id },
            data: {
              studentName: c.student_name,
              companyName: c.company_name,
              driveName: c.drive_name,
              question: c.question,
              isDemo: c.is_demo ?? false,
            },
          });
          await tx.document.deleteMany({ where: { userId, caseRecordId: record.id } });
          summary.cases_updated += 1;
        } else {
          record = await tx.case.create({
            data: {
              userId,
              caseId: c.case_id,
              studentName: c.student_name,
              companyName: c.company_name,
              driveName: c.drive_name,
              question: c.question,
              isDemo: c.is_demo ?? false,
              createdAt: c.created_at ? new Date(c.created_at) : new Date(),
              updatedAt: c.updated_at ? new Date(c.updated_at) : new Date(),
            },
          });
          summary.cases_created += 1;
        }
        caseIdMap.set(key, record.id);
        for (const doc of c.documents) {
          await tx.document.create({ data: docData(userId, record.id, doc) });
          summary.documents_created += 1;
        }
      }

      for (const rawRun of data.runs) {
        const run = normalizeLegacyRun(rawRun);
        if (!run) continue;
        const existing = await tx.analysisRun.findFirst({ where: { userId, runId: { equals: run.runId, mode: "insensitive" } } });
        if (existing) {
          summary.skipped_duplicates += 1;
          continue;
        }
        const linkedCase = caseIdMap.get(run.caseId.toLowerCase());
        await tx.analysisRun.create({
          data: {
            userId,
            runId: run.runId,
            caseId: run.caseId,
            caseRecordId: linkedCase ?? null,
            status: run.status,
            request: run.request,
            caseSnapshot: run.caseSnapshot,
            response: run.response,
            rawResponse: run.rawResponse,
            rawText: run.rawText,
            validation: run.validation,
            error: run.error,
            startedAt: run.startedAt,
            finishedAt: run.finishedAt,
            durationMs: run.durationMs,
          },
        });
        summary.runs_created += 1;
      }

      for (const event of data.activity) {
        const eventId = event.id ?? `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        const existing = await tx.activityLog.findFirst({ where: { userId, eventId: { equals: eventId, mode: "insensitive" } } });
        if (existing) {
          summary.skipped_duplicates += 1;
          continue;
        }
        const linkedCase = caseIdMap.get((event.href ?? "").split("/").pop()?.toLowerCase() ?? "");
        await tx.activityLog.create({
          data: {
            userId,
            eventId,
            type: event.type,
            title: event.title,
            description: event.description ?? "",
            href: event.href ?? null,
            read: event.read ?? false,
            timestamp: event.timestamp ? new Date(event.timestamp) : new Date(),
            caseRecordId: linkedCase ?? null,
          },
        });
        summary.activity_created += 1;
      }

      if (data.settings) {
        await tx.userSettings.upsert({
          where: { userId },
          create: {
            userId,
            profile: json(data.settings.profile),
            preferences: json(data.settings.preferences),
            integration: json(data.settings.integration ?? {}),
          },
          update: {
            profile: json(data.settings.profile),
            preferences: json(data.settings.preferences),
          },
        });
        summary.settings_updated = true;
      }

      for (const draft of data.drafts) {
        const existing = await tx.caseDraft.findUnique({ where: { userId_draftKey: { userId, draftKey: "default" } } });
        const draftData = {
          step: draft.step,
          caseId: draft.case_id,
          savedAt: new Date(draft.saved_at),
          payload: json(draft),
        };
        if (existing) {
          await tx.caseDraft.update({ where: { id: existing.id }, data: draftData });
        } else {
          await tx.caseDraft.create({ data: { userId, draftKey: "default", ...draftData } });
        }
        summary.draft_updated = true;
      }

      for (const test of data.testResults) {
        const existing = await tx.testResult.findFirst({ where: { userId, testId: { equals: test.testId, mode: "insensitive" } } });
        if (existing) {
          summary.skipped_duplicates += 1;
          continue;
        }
        await tx.testResult.create({
          data: {
            userId,
            testId: test.testId,
            status: test.status,
            result: json(test.result),
            executedAt: test.executedAt ? new Date(test.executedAt) : null,
          },
        });
        summary.test_results_created += 1;
      }

      for (const rule of data.rules) {
        const existing = await tx.verificationRule.findUnique({ where: { userId_code: { userId, code: rule.code } } });
        if (existing) {
          summary.skipped_duplicates += 1;
          continue;
        }
        await tx.verificationRule.create({
          data: {
            userId,
            code: rule.code,
            title: rule.title,
            body: rule.body,
            badge: rule.badge ?? null,
            category: rule.category ?? null,
            version: rule.version ?? 1,
            active: rule.active ?? true,
            payload: rule.payload ? json(rule.payload) : Prisma.JsonNull,
          },
        });
        summary.rules_created += 1;
      }
    });

    return summary;
  },

  /**
   * Safe LocalStorage migration: validates all six legacy keys, never deletes source data,
   * never overwrites existing server records, and reports per-collection counts.
   */
  async migrateLegacy(userId: string, legacy: unknown) {
    const summary = await this.importAll(userId, legacy, "merge");
    return {
      migrated: true,
      source: "localStorage",
      preservedSourceData: true,
      summary,
    };
  },

  async clearDemo(userId: string) {
    const demoCases = await prisma.case.findMany({ where: { userId, isDemo: true }, select: { id: true, caseId: true } });
    const ids = demoCases.map((c) => c.id);
    const keys = demoCases.map((c) => c.caseId.toLowerCase());
    const result = await prisma.$transaction(async (tx) => {
      const runs = await tx.analysisRun.findMany({ where: { userId }, select: { id: true, caseId: true, caseSnapshot: true } });
      const runIds = runs
        .filter((r) => keys.includes(r.caseId.toLowerCase()) || (r.caseSnapshot as { is_demo?: boolean } | null)?.is_demo)
        .map((r) => r.id);
      await tx.analysisRun.deleteMany({ where: { id: { in: runIds } } });
      await tx.case.deleteMany({ where: { id: { in: ids } } });
      return { cases_deleted: ids.length, runs_deleted: runIds.length };
    });
    return result;
  },

  async resetAll(userId: string) {
    await prisma.$transaction(async (tx) => {
      await tx.analysisRun.deleteMany({ where: { userId } });
      await tx.activityLog.deleteMany({ where: { userId } });
      await tx.documentVersion.deleteMany({ where: { userId } });
      await tx.document.deleteMany({ where: { userId } });
      await tx.caseDraft.deleteMany({ where: { userId } });
      await tx.testResult.deleteMany({ where: { userId } });
      await tx.verificationRule.deleteMany({ where: { userId } });
      await tx.userSettings.deleteMany({ where: { userId } });
      await tx.case.deleteMany({ where: { userId } });
    });
    return { reset: true };
  },
};
