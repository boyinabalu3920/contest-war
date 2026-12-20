import type {
  AnalysisError,
  AnalysisRequest,
  AnalysisResponse,
  ValidationResult,
} from "@/types";
import { validateAnalysisResponse } from "./validateResponse";

// Kept strictly shorter than the server proxy upstream timeout (28s)
// so the frontend can surface timeout errors reliably.
const CLIENT_TIMEOUT_MS = 25_000;

export type AnalysisServiceSuccess = {
  ok: true;
  status: number;
  data: AnalysisResponse;
  rawData: unknown;
  rawText: string;
  validation: ValidationResult;
  duration_ms: number;
};

export type AnalysisServiceInvalid = {
  ok: false;
  error: AnalysisError;
  status?: number;
  rawData?: unknown;
  rawText?: string;
  validation?: ValidationResult;
  duration_ms: number;
};

export type AnalysisServiceResult =
  | AnalysisServiceSuccess
  | AnalysisServiceInvalid;

export interface AnalyzeOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

function getEndpointUrl(): string {
  const base = (process.env.NEXT_PUBLIC_API_BASE ?? "").trim().replace(/\/+$/, "");
  return `${base}/api/context-war`;
}

export async function analyzeEligibility(
  request: AnalysisRequest,
  options: AnalyzeOptions = {}
): Promise<AnalysisServiceResult> {
  const startedAt = performance.now();
  const timeoutMs = options.timeoutMs ?? CLIENT_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  let userAborted = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    userAborted = true;
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      window.clearTimeout(timer);
      return {
        ok: false,
        error: {
          type: "aborted",
          message: "Analysis request was cancelled.",
        },
        duration_ms: Math.round(performance.now() - startedAt),
      };
    }
    options.signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(getEndpointUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
      signal: controller.signal,
    });

    const duration_ms = Math.round(performance.now() - startedAt);
    const rawText = await response.text();

    if (!response.ok) {
      let message = `Server returned HTTP ${response.status} (${response.statusText || "Error"}).`;
      try {
        const parsedError = JSON.parse(rawText) as { error?: unknown; message?: unknown };
        if (typeof parsedError.error === "string" && parsedError.error.trim()) {
          message = parsedError.error;
        } else if (typeof parsedError.message === "string" && parsedError.message.trim()) {
          message = parsedError.message;
        }
      } catch {
        // Keep generic message
      }

      return {
        ok: false,
        status: response.status,
        rawText,
        duration_ms,
        error: {
          type: "http",
          status: response.status,
          message,
          rawText,
        },
      };
    }

    let rawData: unknown;
    try {
      rawData = JSON.parse(rawText) as unknown;
    } catch {
      return {
        ok: false,
        status: response.status,
        rawText,
        duration_ms,
        error: {
          type: "invalid_json",
          status: response.status,
          message: "The backend returned a non-JSON response body.",
          rawText,
        },
      };
    }

    const validation = validateAnalysisResponse(rawData, request.documents);

    if (!validation.valid) {
      return {
        ok: false,
        status: response.status,
        rawData,
        rawText,
        validation,
        duration_ms,
        error: {
          type: "invalid_response",
          status: response.status,
          message: `Response failed schema validation: ${validation.errors[0] ?? "Invalid format."}`,
          rawText,
        },
      };
    }

    return {
      ok: true,
      status: response.status,
      data: rawData as AnalysisResponse,
      rawData,
      rawText,
      validation,
      duration_ms,
    };
  } catch (err) {
    const duration_ms = Math.round(performance.now() - startedAt);

    if (userAborted) {
      return {
        ok: false,
        duration_ms,
        error: {
          type: "aborted",
          message: "Analysis request was cancelled by the user.",
        },
      };
    }

    if (timedOut) {
      return {
        ok: false,
        duration_ms,
        error: {
          type: "timeout",
          message: `Request timed out after ${Math.round(timeoutMs / 1000)} seconds while waiting for the backend.`,
        },
      };
    }

    const message =
      err instanceof Error ? err.message : "Network error while contacting /api/context-war.";

    return {
      ok: false,
      duration_ms,
      error: {
        type: "network",
        message,
      },
    };
  } finally {
    window.clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function testBackendConnection(): Promise<AnalysisServiceResult> {
  const probeRequest: AnalysisRequest = {
    case_id: "HEALTHCHECK-PING",
    question: "Connection verification ping. Is this test student eligible?",
    documents: [
      {
        id: "D1",
        text: "[TYPE: FINAL POLICY] [AUTHORITY: high] [STATUS: active] Title: Ping Policy Content: Connection check policy requiring CGPA >= 7.0 and 0 backlogs.",
      },
      {
        id: "D2",
        text: "[TYPE: OFFICIAL RECORD] [AUTHORITY: high] [STATUS: active] Title: Ping Record Content: Test record shows CGPA 8.0 and 0 active backlogs.",
      },
    ],
  };

  return analyzeEligibility(probeRequest, { timeoutMs: 22_000 });
}
