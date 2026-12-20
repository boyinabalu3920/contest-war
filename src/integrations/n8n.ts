import { env } from "../config/env";
import { HttpError } from "../utils/errors";
import { logger } from "../utils/logger";

export interface N8nPayload {
  case_id: string;
  question: string;
  documents: Array<{ id: string; text: string }>;
}

export interface N8nResult {
  ok: boolean;
  status: number;
  rawText: string;
  data?: unknown;
  error?: string;
  attempts: number;
}

export function isN8nConfigured(): boolean {
  return env.N8N_URL.trim().length > 0;
}

function validatedUrl(): string | null {
  const raw = env.N8N_URL.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Preserves the exact payload contract used by the existing frontend. */
export async function callN8nWorkflow(payload: N8nPayload): Promise<N8nResult> {
  const url = validatedUrl();
  if (!url) {
    throw new HttpError(
      503,
      "N8N_URL is not configured on the backend. Set it in backend/.env to enable live analysis.",
      "N8N_NOT_CONFIGURED"
    );
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (env.N8N_API_KEY) headers["X-API-Key"] = env.N8N_API_KEY;

  let lastError = "";
  const attempts = env.N8N_MAX_RETRIES + 1;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.N8N_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const rawText = await response.text();
      if (!response.ok) {
        lastError = `n8n webhook returned HTTP ${response.status}`;
        if (response.status < 500) {
          return { ok: false, status: response.status, rawText, error: lastError, attempts: attempt };
        }
      } else {
        let data: unknown;
        try {
          data = JSON.parse(rawText) as unknown;
        } catch {
          return {
            ok: false,
            status: response.status,
            rawText,
            error: "n8n webhook returned a non-JSON response",
            attempts: attempt,
          };
        }
        return { ok: true, status: response.status, rawText, data, attempts: attempt };
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Unknown n8n request error";
    } finally {
      clearTimeout(timer);
    }
    if (attempt < attempts) {
      logger.warn({ attempt, error: lastError }, "Retrying n8n workflow call");
    }
  }
  return {
    ok: false,
    status: 502,
    rawText: "",
    error: `Failed to reach n8n webhook: ${lastError}`,
    attempts,
  };
}
