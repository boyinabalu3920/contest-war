import { env } from "../config/env";
import { HttpError, ValidationError } from "../utils/errors";

export interface ResumeUpload {
  originalName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

export interface ResumeSubmissionInput {
  caseId: string;
  studentName: string;
  companyName: string;
  driveName: string;
  question: string;
  userId: string;
  file: ResumeUpload;
}

export interface ResumeSubmissionResult {
  ok: true;
  webhook_status: number;
  webhook_response?: unknown;
}

function isPdf(file: ResumeUpload): boolean {
  return (
    file.mimeType === "application/pdf" ||
    file.originalName.toLowerCase().endsWith(".pdf")
  );
}

/**
 * Forwards a candidate submission to the n8n webhook as multipart/form-data.
 * The n8n URL is server-side configuration and is never returned to the browser.
 */
export async function submitResumeToN8n(
  input: ResumeSubmissionInput
): Promise<ResumeSubmissionResult> {
  if (!isPdf(input.file)) {
    throw new ValidationError("Only PDF resumes are accepted");
  }
  if (!input.file.buffer.length) {
    throw new ValidationError("The uploaded resume is empty");
  }

  const form = new FormData();
  form.append("case_id", input.caseId);
  form.append("student_name", input.studentName);
  // Alias kept for n8n workflows that name the candidate field generically.
  form.append("candidate_name", input.studentName);
  form.append("company_name", input.companyName);
  form.append("drive_name", input.driveName);
  form.append("question", input.question);
  form.append("user_id", input.userId);
  form.append("submitted_at", new Date().toISOString());
  form.append(
    "resume",
    new Blob([new Uint8Array(input.file.buffer)], { type: "application/pdf" }),
    input.file.originalName
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.N8N_TIMEOUT_MS);
  const webhookUrl = env.RECRUITMENT_WEBHOOK_URL;

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });
    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { raw: text.slice(0, 1000) };
      }
    }
    if (!response.ok) {
      throw new HttpError(
        502,
        `n8n webhook returned HTTP ${response.status}`,
        "WEBHOOK_ERROR",
        parsed ?? undefined
      );
    }
    return {
      ok: true,
      webhook_status: response.status,
      ...(parsed !== null ? { webhook_response: parsed } : {}),
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new HttpError(504, "n8n webhook timed out", "WEBHOOK_TIMEOUT");
    }
    throw new HttpError(
      502,
      "Could not reach the n8n webhook",
      "WEBHOOK_UNAVAILABLE",
      { message: error instanceof Error ? error.message : String(error) }
    );
  } finally {
    clearTimeout(timer);
  }
}
