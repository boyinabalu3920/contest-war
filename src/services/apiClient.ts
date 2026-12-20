import type {
  ActivityEvent,
  AnalysisRun,
  AppExportBundle,
  AppSettings,
  Case,
  CaseDraft,
  Decision,
  Doc,
} from "@/types";

/**
 * Centralized backend API client.
 * PostgreSQL (through this API) is the primary source of truth. LocalStorage is
 * retained only for the session token, safe migration source, and offline fallback.
 */
const BACKEND_URL = ((process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000") as string)
  .trim()
  .replace(/\/+$/, "");
const TOKEN_KEY = "context_war_session_v1";
const REQUEST_TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string = "API_ERROR"
  ) {
    super(message);
    this.name = "ApiError";
  }
}

let token: string | null = null;
let bootstrapInFlight: Promise<string> | null = null;

function readStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeToken(value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value) window.localStorage.setItem(TOKEN_KEY, value);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Token persistence is best-effort; in-memory session still works.
  }
}

export function setSessionToken(value: string | null): void {
  token = value;
  storeToken(value);
}

export function clearSession(): void {
  token = null;
  storeToken(null);
}

async function rawRequest(path: string, init: RequestInit = {}, auth = true): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const isFormBody =
    typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = {
    // Let fetch set the multipart boundary when uploading files.
    ...(isFormBody ? {} : { "Content-Type": "application/json" }),
    Accept: "application/json",
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (auth) {
    const current = await ensureToken();
    headers.Authorization = `Bearer ${current}`;
  }
  try {
    return await fetch(`${BACKEND_URL}/api${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const err = body as { error?: unknown; code?: unknown } | null;
    const message =
      typeof err?.error === "string" && err.error.trim()
        ? err.error
        : `Backend request failed (HTTP ${response.status}).`;
    throw new ApiError(message, response.status, typeof err?.code === "string" ? err.code : "API_ERROR");
  }
  return body as T;
}

/** Retry idempotent GET requests on transient network failures. */
async function request<T>(path: string, init: RequestInit = {}, retries = 0): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await parseResponse<T>(await rawRequest(path, init));
    } catch (error) {
      lastError = error;
      const transient =
        error instanceof TypeError ||
        (error instanceof Error && error.name === "AbortError") ||
        (error instanceof ApiError && error.status >= 500);
      if (!transient || attempt === retries) throw error;
    }
  }
  throw lastError;
}

export async function ensureToken(): Promise<string> {
  if (token) return token;
  const stored = readStoredToken();
  if (stored) {
    token = stored;
    return stored;
  }
  if (bootstrapInFlight) return bootstrapInFlight;
  bootstrapInFlight = (async () => {
    const response = await fetch(`${BACKEND_URL}/api/auth/bootstrap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    const body = await parseResponse<{ token: string }>(response);
    token = body.token;
    storeToken(body.token);
    return body.token;
  })();
  try {
    return await bootstrapInFlight;
  } finally {
    bootstrapInFlight = null;
  }
}

export async function pingBackend(): Promise<boolean> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/health`, { signal: AbortSignal.timeout(5000) });
    const body = (await response.json()) as { ok?: boolean };
    return response.ok && body.ok === true;
  } catch {
    return false;
  }
}

// ---------- Domain API ----------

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

export interface ResumeSubmissionInput {
  case_id: string;
  student_name: string;
  company_name: string;
  drive_name: string;
  question: string;
  resume: File;
}

export interface ResumeSubmissionResult {
  ok: boolean;
  webhook_status: number;
  webhook_response?: unknown;
}

export const api = {
  async getCases(): Promise<Case[]> {
    const result = await request<{ cases: Case[] }>("/cases?pageSize=200", {}, 2);
    return result.cases;
  },
  async getCase(caseId: string): Promise<Case> {
    return request<Case>(`/cases/${encodeURIComponent(caseId)}`, {}, 1);
  },
  async saveCase(caseData: Case): Promise<Case> {
    const exists = await this.getCase(caseData.case_id).catch(() => null);
    if (exists) {
      return request<Case>(`/cases/${encodeURIComponent(caseData.case_id)}`, {
        method: "PATCH",
        body: JSON.stringify(caseData),
      });
    }
    return request<Case>("/cases", { method: "POST", body: JSON.stringify(caseData) });
  },
  async submitResume(input: ResumeSubmissionInput): Promise<ResumeSubmissionResult> {
    const form = new FormData();
    form.append("case_id", input.case_id);
    form.append("student_name", input.student_name);
    form.append("company_name", input.company_name);
    form.append("drive_name", input.drive_name);
    form.append("question", input.question);
    form.append("resume", input.resume, input.resume.name);
    return request<ResumeSubmissionResult>("/recruitment/submit", {
      method: "POST",
      body: form,
    });
  },
  async deleteCase(caseId: string): Promise<void> {
    await request(`/cases/${encodeURIComponent(caseId)}`, { method: "DELETE" });
  },
  async duplicateCase(caseId: string): Promise<Case> {
    return request<Case>(`/cases/${encodeURIComponent(caseId)}/duplicate`, { method: "POST" });
  },
  async getStats(): Promise<Record<string, unknown>> {
    return request<Record<string, unknown>>("/cases/stats");
  },

  async getDocuments(): Promise<Array<Doc & { case_id: string }>> {
    const result = await request<{ documents: Array<Doc & { case_id: string }> }>("/documents/all", {}, 1);
    return result.documents;
  },
  async updateDocument(caseId: string, docId: string, updated: Doc): Promise<Case> {
    await request(`/documents/${encodeURIComponent(docId)}`, {
      method: "PATCH",
      body: JSON.stringify(updated),
    });
    return request<Case>(`/cases/${encodeURIComponent(caseId)}`);
  },
  async deleteDocument(caseId: string, docId: string): Promise<Case> {
    await request(`/documents/${encodeURIComponent(docId)}`, { method: "DELETE" });
    return request<Case>(`/cases/${encodeURIComponent(caseId)}`);
  },

  async getRuns(caseId?: string): Promise<AnalysisRun[]> {
    const query = caseId ? `?caseId=${encodeURIComponent(caseId)}` : "";
    const result = await request<{ runs: AnalysisRun[] }>(`/analysis${query}`, {}, 1);
    return result.runs;
  },
  async saveRun(run: AnalysisRun): Promise<AnalysisRun> {
    return request<AnalysisRun>("/analysis/save", { method: "POST", body: JSON.stringify(run) });
  },
  async getRules(): Promise<Array<Record<string, unknown>>> {
    const result = await request<{ rules: Array<Record<string, unknown>> }>("/data/rules", {}, 1);
    return result.rules;
  },

  async getActivity(): Promise<ActivityEvent[]> {
    const result = await request<{ activity: ActivityEvent[] }>("/data/activity", {}, 1);
    return result.activity;
  },
  async addActivity(event: ActivityEvent): Promise<ActivityEvent> {
    return request<ActivityEvent>("/data/activity", { method: "POST", body: JSON.stringify(event) });
  },
  async markAllActivityRead(): Promise<ActivityEvent[]> {
    const result = await request<{ activity: ActivityEvent[] }>("/data/activity/read-all", { method: "PATCH" });
    return result.activity;
  },

  async getSettings(): Promise<AppSettings> {
    return request<AppSettings>("/data/settings", {}, 1);
  },
  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    return request<AppSettings>("/data/settings", { method: "PUT", body: JSON.stringify(settings) });
  },

  async getDraft(): Promise<CaseDraft | null> {
    try {
      return await request<CaseDraft>("/data/drafts/default", {}, 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },
  async saveDraft(draft: CaseDraft, ifMatch?: string): Promise<void> {
    await request(`/data/drafts/default`, {
      method: "PUT",
      body: JSON.stringify(draft),
      headers: ifMatch ? { "If-Match": ifMatch } : {},
    });
  },
  async clearDraft(): Promise<void> {
    await request("/data/drafts/default", { method: "DELETE" });
  },

  async getTestResults(): Promise<Record<string, unknown>> {
    const result = await request<{ results: Array<Record<string, unknown>> }>("/data/test-results", {}, 1);
    return Object.fromEntries(result.results.map((r) => [String(r.testId), r]));
  },
  async saveTestResult(testId: string, result: Record<string, unknown>): Promise<void> {
    const { status, executedAt, ...payload } = result;
    await request(`/data/test-results/${encodeURIComponent(testId)}`, {
      method: "PUT",
      body: JSON.stringify({
        testId,
        ...(typeof status === "string" ? { status } : {}),
        ...(typeof executedAt === "string" ? { executedAt } : {}),
        result: payload,
      }),
    });
  },
  async resetTestResults(): Promise<void> {
    await request("/data/test-results/reset", { method: "POST" });
  },

  async exportAll(): Promise<AppExportBundle> {
    return request<AppExportBundle>("/data/export", {}, 1);
  },
  async importAll(bundle: unknown, mode: "merge" | "replace" = "merge"): Promise<ImportSummary> {
    return request<ImportSummary>("/data/import", {
      method: "POST",
      body: JSON.stringify({ ...(bundle as Record<string, unknown>), mode }),
    });
  },
  async migrateLegacy(payload: unknown): Promise<{ migrated: boolean; summary: ImportSummary }> {
    return request<{ migrated: boolean; summary: ImportSummary }>("/data/migrate", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  async clearDemo(): Promise<{ cases_deleted: number; runs_deleted: number }> {
    return request("/data/clear-demo", { method: "POST" });
  },
  async reset(): Promise<void> {
    await request("/data/reset", { method: "POST" });
    clearSession();
  },

  async score(
    expectedDecision: string,
    expectedEvidence: string[],
    actualDecision?: string,
    actualEvidence?: string[]
  ): Promise<{ decisionScore: number; evidenceScore: number; totalScore: number }> {
    return request("/data/score", {
      method: "POST",
      body: JSON.stringify({ expectedDecision, expectedEvidence, actualDecision, actualEvidence }),
    });
  },

  /** Latest valid decision for a case, resolved from persisted runs. */
  async latestDecision(caseId: string): Promise<Decision | undefined> {
    const runs = await this.getRuns(caseId);
    const valid = runs.find((r) => r.validation?.valid && r.response?.decision);
    return valid?.response?.decision;
  },
};
