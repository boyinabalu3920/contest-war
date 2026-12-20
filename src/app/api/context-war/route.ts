import { NextRequest, NextResponse } from "next/server";
import { MAX_DOCUMENTS_PER_CASE } from "../../../types";

export const maxDuration = 30;

// Strictly longer than the frontend client timeout (25s) so the UI reliably receives
// or times out cleanly before the server function terminates (30s).
const FORWARD_TIMEOUT_MS = 28_000;
const BACKEND_URL = ((process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000") as string)
  .trim()
  .replace(/\/+$/, "");

interface SanitizedPayload {
  case_id: string;
  question: string;
  documents: Array<{ id: string; text: string }>;
}

const MAX_DOC_TEXT_LENGTH = 20_000;

function sanitizeRequestBody(input: unknown): { ok: true; payload: SanitizedPayload } | { ok: false; error: string } {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const record = input as Record<string, unknown>;
  const caseId = typeof record.case_id === "string" ? record.case_id.trim() : "";
  if (caseId.length < 2 || caseId.length > 64 || !/^[A-Za-z0-9._-]+$/.test(caseId)) {
    return { ok: false, error: '"case_id" must be 2-64 characters using letters, numbers, dots, dashes, or underscores.' };
  }
  const question = typeof record.question === "string" ? record.question.trim() : "";
  if (question.length < 10 || question.length > 1000) {
    return { ok: false, error: '"question" must be between 10 and 1000 characters.' };
  }
  if (!Array.isArray(record.documents)) {
    return { ok: false, error: 'Missing or invalid "documents" array.' };
  }
  if (record.documents.length < 1 || record.documents.length > MAX_DOCUMENTS_PER_CASE) {
    return { ok: false, error: `"documents" must contain between 1 and ${MAX_DOCUMENTS_PER_CASE} items.` };
  }
  const documents: SanitizedPayload["documents"] = [];
  for (let i = 0; i < record.documents.length; i += 1) {
    const doc = record.documents[i] as Record<string, unknown> | null;
    if (!doc || typeof doc !== "object") {
      return { ok: false, error: `Document at index ${i} must be a JSON object.` };
    }
    const id = typeof doc.id === "string" ? doc.id.trim() : "";
    if (id.length < 1 || id.length > 32 || !/^[A-Za-z0-9._-]+$/.test(id)) {
      return { ok: false, error: `Document at index ${i} has an invalid "id".` };
    }
    const text = typeof doc.text === "string" ? doc.text.trim() : "";
    if (text.length < 1 || text.length > MAX_DOC_TEXT_LENGTH) {
      return { ok: false, error: `Document at index ${i} has "text" that must be 1-${MAX_DOC_TEXT_LENGTH} characters.` };
    }
    documents.push({ id, text });
  }
  const uniqueIds = new Set(documents.map((doc) => doc.id));
  if (uniqueIds.size !== documents.length) {
    return { ok: false, error: 'Document "id" values must be unique.' };
  }
  return { ok: true, payload: { case_id: caseId, question, documents } };
}

/** The existing UI contract: analyze via the backend, which owns n8n credentials and persistence. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  let parsedBody: unknown;
  try {
    parsedBody = (await request.json()) as unknown;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }
  const sanitized = sanitizeRequestBody(parsedBody);
  if (!sanitized.ok) {
    return NextResponse.json({ error: sanitized.error }, { status: 400 });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FORWARD_TIMEOUT_MS);

  try {
    // Obtain a server-side session token (the UI has no login screen).
    const bootstrap = await fetch(`${BACKEND_URL}/api/auth/bootstrap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
    });
    if (!bootstrap.ok) throw new Error(`Backend authentication failed (HTTP ${bootstrap.status})`);
    const session = (await bootstrap.json()) as { token: string };

    const upstream = await fetch(`${BACKEND_URL}/api/analysis/forward`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(sanitized.payload),
      signal: controller.signal,
    });

    const contentType = upstream.headers.get("content-type") ?? "application/json; charset=utf-8";
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": contentType, "X-Persistence": "postgresql" },
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    const message = isAbort
      ? "Analysis timed out after 28 seconds."
      : err instanceof Error
        ? `Failed to reach the analysis backend: ${err.message}`
        : "Failed to reach the analysis backend.";
    return NextResponse.json({ error: message }, { status: 503 });
  } finally {
    clearTimeout(timeoutId);
  }
}
