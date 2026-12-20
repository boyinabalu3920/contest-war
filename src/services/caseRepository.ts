import type {
  ActivityEvent,
  AnalysisRun,
  AppExportBundle,
  AppSettings,
  Case,
  CaseDraft,
  Decision,
  Doc,
  TestExecutionResult,
} from "@/types";
import { MAX_DOCUMENTS_PER_CASE } from "@/types";

export const STORAGE_KEYS = {
  CASES: "context_war_cases_v1",
  RUNS: "context_war_runs_v1",
  ACTIVITY: "context_war_activity_v1",
  SETTINGS: "context_war_settings_v1",
  DRAFT: "context_war_case_draft_v1",
  TEST_RESULTS: "context_war_test_results_v1",
} as const;

export const STORAGE_SCHEMA_VERSION = 1;
const MAX_RUNS = 500;
const MAX_ACTIVITY = 100;

export const DEFAULT_SETTINGS: AppSettings = {
  profile: {
    name: "Placement Coordinator",
    email: "placement.office@university.edu",
    role: "Eligibility Reviewer",
  },
  preferences: {
    theme: "light",
    tableDensity: "comfortable",
    dateFormat: "short",
  },
};

export class StorageWriteError extends Error {
  code: "unavailable" | "quota" | "unknown" | "invalid_input";
  constructor(
    message: string,
    code: StorageWriteError["code"] = "unknown"
  ) {
    super(message);
    this.name = "StorageWriteError";
    this.code = code;
  }
}

export interface ICaseRepository {
  getCases(): Case[];
  getCaseById(caseId: string): Case | undefined;
  saveCase(caseData: Case): Case[];
  updateCase(caseId: string, updater: (existing: Case) => Case): Case[];
  deleteCase(caseId: string): Case[];
  replaceCases(cases: Case[]): Case[];

  getAllDocuments(): Array<
    Doc & { case_id: string; student_name: string; company_name: string; is_demo?: boolean }
  >;
  updateDocument(caseId: string, docId: string, updated: Doc): Case[];
  deleteDocument(caseId: string, docId: string): Case[];

  getRuns(): AnalysisRun[];
  getRunsByCaseId(caseId: string): AnalysisRun[];
  saveRun(run: AnalysisRun): AnalysisRun[];
  replaceRuns(runs: AnalysisRun[]): AnalysisRun[];

  getActivity(): ActivityEvent[];
  addActivity(event: ActivityEvent): ActivityEvent[];
  markAllActivityRead(): ActivityEvent[];
  replaceActivity(events: ActivityEvent[]): ActivityEvent[];

  getSettings(): AppSettings;
  saveSettings(settings: AppSettings): AppSettings;

  getDraft(): CaseDraft | null;
  saveDraft(draft: CaseDraft): void;
  clearDraft(): void;

  getTestResults(): Record<string, TestExecutionResult>;
  saveTestResults(results: Record<string, TestExecutionResult>): void;
  clearTestResults(): void;

  clearDemoData(): { cases: Case[]; runs: AnalysisRun[] };
  exportAll(): AppExportBundle;
  importAll(
    bundle: unknown
  ): { cases: Case[]; runs: AnalysisRun[]; activity: ActivityEvent[]; settings: AppSettings };
  resetAll(): void;
}

function isBrowser(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const ls = window.localStorage;
    const probe = "__cw_storage_probe__";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
    return true;
  } catch {
    // localStorage exists but may be unavailable for writes (private/quota/sandbox).
    // We still allow read attempts via safeReadJson; write helpers will report errors.
    try {
      return Boolean(window.localStorage);
    } catch {
      return false;
    }
  }
}

function storageAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage);
  } catch {
    return false;
  }
}

function backupCorruptRaw(key: string, raw: string): void {
  try {
    const backupKey = `${key}__corrupt_backup`;
    // Preserve the first/earliest corrupt snapshot only (do not overwrite an existing backup).
    if (window.localStorage.getItem(backupKey) === null) {
      window.localStorage.setItem(backupKey, raw);
    }
  } catch {
    // Best-effort; never throw during reads.
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (!storageAvailable()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed === null || parsed === undefined) return fallback;
      return parsed as T;
    } catch {
      // Corrupted JSON: keep the raw value in place and also save a backup copy.
      backupCorruptRaw(key, raw);
      console.warn(`[context-war] Corrupted JSON detected for "${key}". Raw value preserved; using safe fallback.`);
      return fallback;
    }
  } catch {
    // Inaccessible storage
    return fallback;
  }
}

function formatStorageError(error: unknown): StorageWriteError {
  const name = (error as { name?: string } | null)?.name ?? "";
  const code = (error as { code?: unknown } | null)?.code;
  const message = error instanceof Error ? error.message : String(error);
  const isQuota =
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    code === 22 ||
    code === 1014;
  if (isQuota) {
    return new StorageWriteError(
      "Browser storage quota was exceeded. Free some space and try again. Existing data was not replaced.",
      "quota"
    );
  }
  if (!storageAvailable()) {
    return new StorageWriteError(
      "Browser storage is unavailable in this context. Changes could not be saved.",
      "unavailable"
    );
  }
  return new StorageWriteError(
    `Could not save data to browser storage: ${message}`,
    "unknown"
  );
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === "undefined") {
    throw new StorageWriteError(
      "Storage is not available during server rendering.",
      "unavailable"
    );
  }
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch (error) {
    throw new StorageWriteError(
      `Could not serialize data for storage: ${error instanceof Error ? error.message : String(error)}`,
      "invalid_input"
    );
  }
  try {
    window.localStorage.setItem(key, serialized);
  } catch (error) {
    throw formatStorageError(error);
  }
}

function safeRemove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch (error) {
    throw formatStorageError(error);
  }
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asIsoString(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const t = value.trim();
  if (!t) return fallback;
  const ms = Date.parse(t);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : fallback;
}

function normalizeDocType(value: unknown): Doc["type"] {
  const allowed = new Set([
    "final_policy",
    "draft_policy",
    "official_record",
    "official_correction",
    "unofficial_message",
    "other",
  ]);
  return typeof value === "string" && allowed.has(value)
    ? (value as Doc["type"])
    : "other";
}

function normalizeAuthority(value: unknown): Doc["authority_level"] {
  return value === "high" || value === "medium" || value === "low" ? value : "medium";
}

function normalizeStatus(value: unknown): Doc["status"] {
  return value === "superseded" ? "superseded" : "active";
}

function normalizeDecision(value: unknown): Decision | null {
  return value === "eligible" || value === "ineligible" || value === "insufficient_info"
    ? value
    : null;
}

function normalizeDoc(value: unknown): Doc | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const id = asNonEmptyString(r.id);
  if (!id) return null;
  const title = asString(r.title).trim() || id;
  const content = asString(r.content);
  const doc: Doc = {
    id,
    title,
    type: normalizeDocType(r.type),
    content,
    authority_level: normalizeAuthority(r.authority_level),
    status: normalizeStatus(r.status),
  };
  const corrects = asNonEmptyString(r.corrects_document_id);
  if (corrects && corrects !== id) doc.corrects_document_id = corrects;
  const related = asNonEmptyString(r.related_document_id);
  if (related && related !== id) doc.related_document_id = related;
  return doc;
}

function dedupeDocs(docs: Doc[]): Doc[] {
  const seen = new Set<string>();
  const out: Doc[] = [];
  for (const doc of docs) {
    const key = doc.id.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(doc);
    if (out.length >= MAX_DOCUMENTS_PER_CASE) break;
  }
  // Drop correction links pointing to missing docs (keeps data consistent, preserves doc itself).
  const ids = new Set(out.map((d) => d.id));
  return out.map((d) => ({
    ...d,
    corrects_document_id:
      d.corrects_document_id && ids.has(d.corrects_document_id)
        ? d.corrects_document_id
        : undefined,
    related_document_id:
      d.related_document_id && ids.has(d.related_document_id)
        ? d.related_document_id
        : undefined,
  }));
}

function normalizeCase(value: unknown): Case | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const case_id = asNonEmptyString(r.case_id);
  if (!case_id) return null;
  const now = new Date().toISOString();
  const created_at = asIsoString(r.created_at, now);
  const updated_at = asIsoString(r.updated_at, created_at);
  const docsRaw = Array.isArray(r.documents) ? r.documents : [];
  const documents = dedupeDocs(
    docsRaw.map(normalizeDoc).filter((d): d is Doc => d !== null)
  );
  const normalized: Case = {
    case_id,
    student_name: asString(r.student_name).trim(),
    company_name: asString(r.company_name).trim(),
    drive_name: asString(r.drive_name).trim(),
    question: asString(r.question).trim(),
    documents,
    created_at,
    updated_at: Date.parse(updated_at) >= Date.parse(created_at) ? updated_at : created_at,
  };
  if (r.is_demo === true) normalized.is_demo = true;
  return normalized;
}

function normalizeCases(value: unknown): Case[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: Case[] = [];
  for (const item of value) {
    const normalized = normalizeCase(item);
    if (!normalized) continue;
    const key = normalized.case_id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
  }
  return out;
}

function normalizeValidation(value: unknown): AnalysisRun["validation"] | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const r = value as Record<string, unknown>;
  if (typeof r.valid !== "boolean") return undefined;
  const errors = Array.isArray(r.errors)
    ? r.errors.filter((e): e is string => typeof e === "string")
    : [];
  return { valid: r.valid, errors };
}

function normalizeAnalysisResponse(value: unknown): AnalysisRun["response"] | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const r = value as Record<string, unknown>;
  const decision = normalizeDecision(r.decision);
  if (!decision) return undefined;
  const evidence = Array.isArray(r.evidence)
    ? r.evidence.filter((e): e is string => typeof e === "string")
    : [];
  const response: NonNullable<AnalysisRun["response"]> = { decision, evidence };
  if (r.explanations && typeof r.explanations === "object" && !Array.isArray(r.explanations)) {
    const entries = Object.entries(r.explanations as Record<string, unknown>).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    );
    if (entries.length > 0) response.explanations = Object.fromEntries(entries);
  }
  return response;
}

function normalizeError(value: unknown): AnalysisRun["error"] | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const r = value as Record<string, unknown>;
  const type = r.type;
  // Preserve the app's actual AnalysisErrorType values; also accept legacy/variant names defensively.
  const allowed = new Set([
    "network",
    "timeout",
    "http",
    "invalid_json",
    "invalid_response",
    "aborted",
  ]);
  const legacyMap: Record<string, NonNullable<AnalysisRun["error"]>["type"]> = {
    network_error: "network",
    http_error: "http",
    unknown_error: "network",
  };
  let normalizedType: NonNullable<AnalysisRun["error"]>["type"] | null = null;
  if (typeof type === "string" && allowed.has(type)) {
    normalizedType = type as NonNullable<AnalysisRun["error"]>["type"];
  } else if (typeof type === "string" && type in legacyMap) {
    normalizedType = legacyMap[type]!;
  }
  if (!normalizedType) return undefined;
  const message = asString(r.message).trim() || "Unknown error";
  const out: NonNullable<AnalysisRun["error"]> = {
    type: normalizedType,
    message,
  };
  if (typeof r.status === "number" && Number.isFinite(r.status)) out.status = r.status;
  if (typeof r.rawText === "string") out.rawText = r.rawText;
  // Backward compat: older/alternate shape may have stored "details"
  if (!out.rawText && typeof r.details === "string") out.rawText = r.details;
  return out;
}

function normalizeCaseSnapshot(value: unknown): AnalysisRun["case_snapshot"] | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const r = value as Record<string, unknown>;
  // Accept current shape; also tolerate older full-case snapshots by mapping known fields.
  const student_name = asString(r.student_name).trim();
  const company_name = asString(r.company_name).trim();
  const drive_name = asString(r.drive_name).trim();
  const question = asString(r.question).trim();
  const docCountRaw = r.document_count;
  const document_count =
    typeof docCountRaw === "number" && Number.isFinite(docCountRaw) && docCountRaw >= 0
      ? Math.floor(docCountRaw)
      : Array.isArray(r.documents)
        ? r.documents.length
        : 0;
  const snapshot: NonNullable<AnalysisRun["case_snapshot"]> = {
    student_name,
    company_name,
    drive_name,
    question,
    document_count,
  };
  if (r.is_demo === true) snapshot.is_demo = true;
  return snapshot;
}

function normalizeRun(value: unknown): AnalysisRun | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const run_id = asNonEmptyString(r.run_id);
  const case_id = asNonEmptyString(r.case_id);
  if (!run_id || !case_id) return null;
  const now = new Date().toISOString();
  const started_at = asIsoString(r.started_at, now);
  const finishedRaw = typeof r.finished_at === "string" ? r.finished_at : (typeof r.completed_at === "string" ? r.completed_at : undefined);
  const finished_at =
    typeof finishedRaw === "string" && finishedRaw.trim()
      ? asIsoString(finishedRaw, started_at)
      : undefined;
  const run: AnalysisRun = {
    run_id,
    case_id,
    started_at,
    finished_at,
    duration_ms:
      typeof r.duration_ms === "number" && Number.isFinite(r.duration_ms) && r.duration_ms >= 0
        ? r.duration_ms
        : undefined,
    request:
      r.request && typeof r.request === "object" && !Array.isArray(r.request)
        ? (r.request as AnalysisRun["request"])
        : { case_id, question: "", documents: [] },
    response: normalizeAnalysisResponse(r.response),
    raw_response: r.raw_response,
    raw_text: typeof r.raw_text === "string" ? r.raw_text : undefined,
    validation: normalizeValidation(r.validation),
    error: normalizeError(r.error),
    case_snapshot: normalizeCaseSnapshot(r.case_snapshot),
  };
  return run;
}

function normalizeRuns(value: unknown): AnalysisRun[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: AnalysisRun[] = [];
  for (const item of value) {
    const normalized = normalizeRun(item);
    if (!normalized) continue;
    if (seen.has(normalized.run_id)) continue;
    seen.add(normalized.run_id);
    out.push(normalized);
  }
  out.sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
  return out.slice(0, MAX_RUNS);
}

function normalizeActivity(value: unknown): ActivityEvent[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: ActivityEvent[] = [];
  const allowed = new Set([
    "case_created","case_updated","case_deleted","case_duplicated","document_updated",
    "document_deleted","analysis_completed","analysis_failed",
    "analysis_invalid","demo_loaded","demo_cleared","data_imported","app_reset","settings_updated",
  ]);
  // Backward-compat mapping for older/alternate event names.
  const legacyTypeMap: Record<string, ActivityEvent["type"]> = {
    data_exported: "settings_updated",
    analysis_started: "analysis_completed",
  };
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const id = asNonEmptyString(r.id);
    const title = asNonEmptyString(r.title);
    const rawType = typeof r.type === "string" ? r.type : "";
    const type = allowed.has(rawType)
      ? (rawType as ActivityEvent["type"])
      : (legacyTypeMap[rawType] ?? null);
    if (!id || !title || !type || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      type,
      title,
      description: asString(r.description),
      timestamp: asIsoString(r.timestamp, new Date().toISOString()),
      href: asNonEmptyString(r.href) ?? undefined,
      read: r.read === true,
    });
    if (out.length >= MAX_ACTIVITY) break;
  }
  return out;
}

function normalizeSettings(value: unknown): AppSettings {
  const raw = value && typeof value === "object" && !Array.isArray(value)
    ? (value as Partial<AppSettings>)
    : {};
  const profileRaw = raw.profile && typeof raw.profile === "object" ? raw.profile : {};
  const prefRaw = raw.preferences && typeof raw.preferences === "object" ? raw.preferences : {};
  const theme = (prefRaw as { theme?: unknown }).theme === "dark" ? "dark" : "light";
  const density = (prefRaw as { tableDensity?: unknown }).tableDensity === "compact" ? "compact" : "comfortable";
  const df = (prefRaw as { dateFormat?: unknown }).dateFormat;
  const dateFormat = df === "relative" || df === "iso" ? df : "short";
  return {
    profile: {
      name: asString((profileRaw as { name?: unknown }).name).trim() || DEFAULT_SETTINGS.profile.name,
      email: asString((profileRaw as { email?: unknown }).email).trim() || DEFAULT_SETTINGS.profile.email,
      role: asString((profileRaw as { role?: unknown }).role).trim() || DEFAULT_SETTINGS.profile.role,
    },
    preferences: { theme, tableDensity: density, dateFormat },
  };
}

function normalizeDraft(value: unknown): CaseDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const step = r.step === 2 ? 2 : r.step === 3 ? 3 : 1;
  const documents = dedupeDocs(
    (Array.isArray(r.documents) ? r.documents : [])
      .map(normalizeDoc)
      .filter((d): d is Doc => d !== null)
  );
  return {
    step,
    case_id: asString(r.case_id),
    student_name: asString(r.student_name),
    company_name: asString(r.company_name),
    drive_name: asString(r.drive_name),
    question: asString(r.question),
    documents,
    saved_at: asIsoString(r.saved_at, new Date().toISOString()),
  };
}

function normalizeTestResults(value: unknown): Record<string, TestExecutionResult> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, TestExecutionResult> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const r = raw as Record<string, unknown>;
    const testId = asNonEmptyString(r.testId) ?? asNonEmptyString(key);
    if (!testId) continue;
    const statusRaw = r.status;
    const status =
      statusRaw === "PASS" || statusRaw === "FAIL" || statusRaw === "ERROR" || statusRaw === "RUNNING" || statusRaw === "NOT_RUN"
        ? statusRaw
        : "NOT_RUN";
    const item: TestExecutionResult = { testId, status: status === "RUNNING" ? "NOT_RUN" : status };
    if (typeof r.executedAt === "string") item.executedAt = asIsoString(r.executedAt, new Date().toISOString());
    if (typeof r.duration_ms === "number" && Number.isFinite(r.duration_ms)) item.duration_ms = r.duration_ms;
    if (typeof r.actualDecision === "string") item.actualDecision = r.actualDecision;
    if (Array.isArray(r.actualEvidence)) item.actualEvidence = r.actualEvidence.filter((e): e is string => typeof e === "string");
    if (typeof r.actualValid === "boolean") item.actualValid = r.actualValid;
    if (Array.isArray(r.validationErrors)) item.validationErrors = r.validationErrors.filter((e): e is string => typeof e === "string");
    if (typeof r.errorMessage === "string") item.errorMessage = r.errorMessage;
    if (typeof r.errorType === "string") item.errorType = r.errorType as TestExecutionResult["errorType"];
    if (typeof r.decisionScore === "number") item.decisionScore = r.decisionScore;
    if (typeof r.evidenceScore === "number") item.evidenceScore = r.evidenceScore;
    if (typeof r.totalScore === "number") item.totalScore = r.totalScore;
    if ("rawResponse" in r) item.rawResponse = r.rawResponse;
    if (typeof r.summary === "string") item.summary = r.summary;
    out[testId] = item;
  }
  return out;
}

function stableCaseForStorage(caseData: Case): Case {
  const normalized = normalizeCase(caseData);
  if (!normalized) {
    throw new StorageWriteError("Case data is invalid and was not saved.", "invalid_input");
  }
  return normalized;
}

export class LocalStorageCaseRepository implements ICaseRepository {
  getCases(): Case[] {
    return normalizeCases(safeReadJson<unknown>(STORAGE_KEYS.CASES, []));
  }

  getCaseById(caseId: string): Case | undefined {
    const needle = caseId.trim().toLowerCase();
    return this.getCases().find((c) => c.case_id.toLowerCase() === needle);
  }

  saveCase(caseData: Case): Case[] {
    const safeCase = stableCaseForStorage(caseData);
    const existing = this.getCases();
    const idx = existing.findIndex((c) => c.case_id.toLowerCase() === safeCase.case_id.toLowerCase());
    const next = idx >= 0 ? existing.map((c, i) => (i === idx ? { ...c, ...safeCase } : c)) : [safeCase, ...existing];
    safeWriteJson(STORAGE_KEYS.CASES, next);
    return next;
  }

  updateCase(caseId: string, updater: (existing: Case) => Case): Case[] {
    const needle = caseId.trim().toLowerCase();
    const existing = this.getCases();
    if (!existing.some((c) => c.case_id.toLowerCase() === needle)) {
      throw new StorageWriteError(
        `Case "${caseId}" was not found. Nothing was changed.`,
        "invalid_input"
      );
    }
    let changed = false;
    const next = existing.map((c) => {
      if (c.case_id.toLowerCase() !== needle) return c;
      changed = true;
      return stableCaseForStorage(updater(c));
    });
    if (!changed) return existing;
    safeWriteJson(STORAGE_KEYS.CASES, next);
    return next;
  }

  deleteCase(caseId: string): Case[] {
    const needle = caseId.trim().toLowerCase();
    const cases = this.getCases();
    const nextCases = cases.filter((c) => c.case_id.toLowerCase() !== needle);
    if (nextCases.length === cases.length) return cases;
    const deletedIds = new Set(
      cases.filter((c) => c.case_id.toLowerCase() === needle).map((c) => c.case_id.toLowerCase())
    );
    const prevRunsRaw = storageAvailable() ? window.localStorage.getItem(STORAGE_KEYS.RUNS) : null;
    const prevCasesRaw = storageAvailable() ? window.localStorage.getItem(STORAGE_KEYS.CASES) : null;
    const nextRuns = this.getRuns().filter((r) => !deletedIds.has(r.case_id.toLowerCase()));
    try {
      // Write runs first: if cases write fails, rollback runs so no data is lost.
      safeWriteJson(STORAGE_KEYS.RUNS, nextRuns);
      safeWriteJson(STORAGE_KEYS.CASES, nextCases);
    } catch (error) {
      try {
        if (prevRunsRaw === null) safeRemove(STORAGE_KEYS.RUNS);
        else window.localStorage.setItem(STORAGE_KEYS.RUNS, prevRunsRaw);
        if (prevCasesRaw === null) safeRemove(STORAGE_KEYS.CASES);
        else window.localStorage.setItem(STORAGE_KEYS.CASES, prevCasesRaw);
      } catch {
        // best-effort rollback
      }
      throw error;
    }
    return nextCases;
  }

  replaceCases(cases: Case[]): Case[] {
    const next = normalizeCases(cases);
    safeWriteJson(STORAGE_KEYS.CASES, next);
    return next;
  }

  getAllDocuments(): Array<Doc & { case_id: string; student_name: string; company_name: string; is_demo?: boolean }> {
    return this.getCases().flatMap((c) =>
      c.documents.map((doc) => ({
        ...doc,
        case_id: c.case_id,
        student_name: c.student_name,
        company_name: c.company_name,
        is_demo: c.is_demo,
      }))
    );
  }

  updateDocument(caseId: string, docId: string, updated: Doc): Case[] {
    const now = new Date().toISOString();
    const normalizedDoc = normalizeDoc(updated);
    if (!normalizedDoc) throw new StorageWriteError("Document data is invalid.", "invalid_input");
    return this.updateCase(caseId, (c) => {
      const exists = c.documents.some((d) => d.id === docId);
      if (!exists) {
        throw new StorageWriteError(
          `Document "${docId}" was not found in case "${caseId}". Nothing was changed.`,
          "invalid_input"
        );
      }
      // Prevent ID collisions when renaming (though UI disables ID edit).
      const collision = c.documents.some((d) => d.id.toLowerCase() === normalizedDoc.id.toLowerCase() && d.id !== docId);
      if (collision) throw new StorageWriteError(`Document ID "${normalizedDoc.id}" already exists in this case.`, "invalid_input");
      return {
        ...c,
        updated_at: now,
        documents: dedupeDocs(c.documents.map((d) => (d.id === docId ? normalizedDoc : d))),
      };
    });
  }

  deleteDocument(caseId: string, docId: string): Case[] {
    const now = new Date().toISOString();
    return this.updateCase(caseId, (c) => {
      if (!c.documents.some((d) => d.id === docId)) {
        throw new StorageWriteError(
          `Document "${docId}" was not found in case "${caseId}". Nothing was changed.`,
          "invalid_input"
        );
      }
      const remaining = c.documents.filter((d) => d.id !== docId);
      return { ...c, updated_at: now, documents: dedupeDocs(remaining) };
    });
  }

  getRuns(): AnalysisRun[] {
    return normalizeRuns(safeReadJson<unknown>(STORAGE_KEYS.RUNS, []));
  }

  getRunsByCaseId(caseId: string): AnalysisRun[] {
    const needle = caseId.trim().toLowerCase();
    return this.getRuns().filter((r) => r.case_id.toLowerCase() === needle);
  }

  saveRun(run: AnalysisRun): AnalysisRun[] {
    const normalized = normalizeRun(run);
    if (!normalized) throw new StorageWriteError("Analysis run data is invalid.", "invalid_input");
    const existing = this.getRuns().filter((r) => r.run_id !== normalized.run_id);
    const next = [normalized, ...existing].slice(0, MAX_RUNS);
    safeWriteJson(STORAGE_KEYS.RUNS, next);
    return next;
  }

  replaceRuns(runs: AnalysisRun[]): AnalysisRun[] {
    const next = normalizeRuns(runs);
    safeWriteJson(STORAGE_KEYS.RUNS, next);
    return next;
  }

  getActivity(): ActivityEvent[] {
    return normalizeActivity(safeReadJson<unknown>(STORAGE_KEYS.ACTIVITY, []));
  }

  addActivity(event: ActivityEvent): ActivityEvent[] {
    const normalized = normalizeActivity([event])[0];
    if (!normalized) throw new StorageWriteError("Activity event is invalid.", "invalid_input");
    const next = [normalized, ...this.getActivity().filter((e) => e.id !== normalized.id)].slice(0, MAX_ACTIVITY);
    safeWriteJson(STORAGE_KEYS.ACTIVITY, next);
    return next;
  }

  markAllActivityRead(): ActivityEvent[] {
    const next = this.getActivity().map((e) => ({ ...e, read: true }));
    safeWriteJson(STORAGE_KEYS.ACTIVITY, next);
    return next;
  }

  replaceActivity(events: ActivityEvent[]): ActivityEvent[] {
    const next = normalizeActivity(events);
    safeWriteJson(STORAGE_KEYS.ACTIVITY, next);
    return next;
  }

  getSettings(): AppSettings {
    return normalizeSettings(safeReadJson<unknown>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS));
  }

  saveSettings(settings: AppSettings): AppSettings {
    const normalized = normalizeSettings(settings);
    safeWriteJson(STORAGE_KEYS.SETTINGS, normalized);
    return normalized;
  }

  getDraft(): CaseDraft | null {
    const parsed = safeReadJson<unknown>(STORAGE_KEYS.DRAFT, null);
    if (parsed === null) return null;
    return normalizeDraft(parsed);
  }

  saveDraft(draft: CaseDraft): void {
    const normalized = normalizeDraft(draft);
    if (!normalized) throw new StorageWriteError("Draft data is invalid.", "invalid_input");
    safeWriteJson(STORAGE_KEYS.DRAFT, normalized);
  }

  clearDraft(): void {
    safeRemove(STORAGE_KEYS.DRAFT);
  }

  getTestResults(): Record<string, TestExecutionResult> {
    return normalizeTestResults(safeReadJson<unknown>(STORAGE_KEYS.TEST_RESULTS, {}));
  }

  saveTestResults(results: Record<string, TestExecutionResult>): void {
    const normalized = normalizeTestResults(results);
    safeWriteJson(STORAGE_KEYS.TEST_RESULTS, normalized);
  }

  clearTestResults(): void {
    safeRemove(STORAGE_KEYS.TEST_RESULTS);
  }

  clearDemoData(): { cases: Case[]; runs: AnalysisRun[] } {
    const allCases = this.getCases();
    const demoIds = new Set(allCases.filter((c) => c.is_demo).map((c) => c.case_id.toLowerCase()));
    const cases = allCases.filter((c) => !c.is_demo);
    const runs = this.getRuns().filter(
      (r) => !demoIds.has(r.case_id.toLowerCase()) && !r.case_snapshot?.is_demo
    );
    const prevRunsRaw = storageAvailable() ? window.localStorage.getItem(STORAGE_KEYS.RUNS) : null;
    const prevCasesRaw = storageAvailable() ? window.localStorage.getItem(STORAGE_KEYS.CASES) : null;
    try {
      safeWriteJson(STORAGE_KEYS.RUNS, runs);
      safeWriteJson(STORAGE_KEYS.CASES, cases);
    } catch (error) {
      try {
        if (prevRunsRaw === null) safeRemove(STORAGE_KEYS.RUNS);
        else window.localStorage.setItem(STORAGE_KEYS.RUNS, prevRunsRaw);
        if (prevCasesRaw === null) safeRemove(STORAGE_KEYS.CASES);
        else window.localStorage.setItem(STORAGE_KEYS.CASES, prevCasesRaw);
      } catch {
        // best-effort rollback
      }
      throw error;
    }
    return { cases, runs };
  }

  exportAll(): AppExportBundle {
    return {
      version: STORAGE_SCHEMA_VERSION,
      exported_at: new Date().toISOString(),
      cases: this.getCases(),
      runs: this.getRuns(),
      activity: this.getActivity(),
      settings: this.getSettings(),
    };
  }

  importAll(
    bundle: unknown
  ): { cases: Case[]; runs: AnalysisRun[]; activity: ActivityEvent[]; settings: AppSettings } {
    if (!bundle || typeof bundle !== "object" || Array.isArray(bundle)) {
      throw new StorageWriteError("Backup file is not a valid JSON object.", "invalid_input");
    }
    const b = bundle as Record<string, unknown>;
    const hasAny =
      "cases" in b || "runs" in b || "activity" in b || "settings" in b || "version" in b;
    if (!hasAny) {
      throw new StorageWriteError("Backup file does not contain recognized Context War data.", "invalid_input");
    }
    if ("cases" in b && !Array.isArray(b.cases)) {
      throw new StorageWriteError("Backup \"cases\" must be an array.", "invalid_input");
    }
    if ("runs" in b && !Array.isArray(b.runs)) {
      throw new StorageWriteError("Backup \"runs\" must be an array.", "invalid_input");
    }
    if ("activity" in b && !Array.isArray(b.activity)) {
      throw new StorageWriteError("Backup \"activity\" must be an array.", "invalid_input");
    }
    if ("settings" in b && (typeof b.settings !== "object" || b.settings === null || Array.isArray(b.settings))) {
      throw new StorageWriteError("Backup \"settings\" must be an object.", "invalid_input");
    }

    // Normalize first (no writes yet) so invalid data doesn't partially overwrite.
    const nextCases = "cases" in b ? normalizeCases(b.cases) : this.getCases();
    const nextRuns = "runs" in b ? normalizeRuns(b.runs) : this.getRuns();
    const nextActivity = "activity" in b ? normalizeActivity(b.activity) : this.getActivity();
    const nextSettings = "settings" in b ? normalizeSettings(b.settings) : this.getSettings();

    // Sanity: if cases/runs were provided but all entries were invalid, reject to avoid accidental wipe.
    if ("cases" in b && Array.isArray(b.cases) && b.cases.length > 0 && nextCases.length === 0) {
      throw new StorageWriteError("Backup cases could not be validated. Import cancelled to protect existing data.", "invalid_input");
    }
    // Cross-reference: keep only runs whose case exists OR that have a snapshot (historical evidence).
    // (We keep snapshot-only runs to avoid losing history when case list is partial.)
    const caseIds = new Set(nextCases.map((c) => c.case_id.toLowerCase()));
    const reconciledRuns = nextRuns.filter(
      (r) => caseIds.has(r.case_id.toLowerCase()) || r.case_snapshot
    );

    // Atomic-ish write: write to a temporary backup of current state in memory; if any write fails, attempt rollback.
    const prev = {
      cases: safeReadJson<unknown>(STORAGE_KEYS.CASES, null),
      runs: safeReadJson<unknown>(STORAGE_KEYS.RUNS, null),
      activity: safeReadJson<unknown>(STORAGE_KEYS.ACTIVITY, null),
      settings: safeReadJson<unknown>(STORAGE_KEYS.SETTINGS, null),
    };
    const hadPrev = {
      cases: storageAvailable() && window.localStorage.getItem(STORAGE_KEYS.CASES) !== null,
      runs: storageAvailable() && window.localStorage.getItem(STORAGE_KEYS.RUNS) !== null,
      activity: storageAvailable() && window.localStorage.getItem(STORAGE_KEYS.ACTIVITY) !== null,
      settings: storageAvailable() && window.localStorage.getItem(STORAGE_KEYS.SETTINGS) !== null,
    };

    try {
      safeWriteJson(STORAGE_KEYS.CASES, nextCases);
      safeWriteJson(STORAGE_KEYS.RUNS, reconciledRuns);
      safeWriteJson(STORAGE_KEYS.ACTIVITY, nextActivity);
      safeWriteJson(STORAGE_KEYS.SETTINGS, nextSettings);
    } catch (error) {
      // Best-effort rollback
      try {
        if (hadPrev.cases) safeWriteJson(STORAGE_KEYS.CASES, prev.cases); else safeRemove(STORAGE_KEYS.CASES);
        if (hadPrev.runs) safeWriteJson(STORAGE_KEYS.RUNS, prev.runs); else safeRemove(STORAGE_KEYS.RUNS);
        if (hadPrev.activity) safeWriteJson(STORAGE_KEYS.ACTIVITY, prev.activity); else safeRemove(STORAGE_KEYS.ACTIVITY);
        if (hadPrev.settings) safeWriteJson(STORAGE_KEYS.SETTINGS, prev.settings); else safeRemove(STORAGE_KEYS.SETTINGS);
      } catch {
        // rollback failed; rethrow original
      }
      throw error;
    }

    return { cases: nextCases, runs: reconciledRuns, activity: nextActivity, settings: nextSettings };
  }

  resetAll(): void {
    // Explicit user action only. Remove keys individually so a failure is reported.
    for (const key of Object.values(STORAGE_KEYS)) {
      safeRemove(key);
    }
  }
}

export const caseRepository: ICaseRepository = new LocalStorageCaseRepository();

// Exported for tests / verification.
export const __testables = {
  normalizeCase,
  normalizeCases,
  normalizeRun,
  normalizeRuns,
  normalizeActivity,
  normalizeSettings,
  normalizeDraft,
  normalizeTestResults,
  normalizeDoc,
};
