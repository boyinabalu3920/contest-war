import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { NotFoundError, ValidationError } from "../utils/errors";
import { callN8nWorkflow, type N8nPayload, type N8nResult } from "../integrations/n8n";
import { analysisResponseSchema } from "../validators/schemas";
import { runToDto } from "./mappers";
import { activityService } from "./activityService";

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;
}

export interface AnalysisInput extends N8nPayload {}

export const analysisService = {
  async run(userId: string, input: AnalysisInput, retryOf?: string) {
    const caseRecord = await prisma.case.findFirst({
      where: { userId, caseId: { equals: input.case_id, mode: "insensitive" } },
    });
    if (!caseRecord) throw new NotFoundError(`Case "${input.case_id}" was not found`);

    const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const startedAt = new Date();
    const started = performance.now();

    let status: "completed" | "failed" | "invalid" = "failed";
    let response: unknown = null;
    let rawResponse: unknown = null;
    let rawText: string | null = null;
    let validation: { valid: boolean; errors: string[] } | null = null;
    let error: { type?: string; status?: number; message?: string; rawText?: string } | null = null;
    let result: N8nResult | null = null;

    try {
      result = await callN8nWorkflow(input);
      rawText = result.rawText;
      if (result.ok && result.data !== undefined) {
        rawResponse = result.data;
        const parsed = analysisResponseSchema.safeParse(result.data);
        validation = {
          valid: parsed.success,
          errors: parsed.success ? [] : parsed.error.issues.map((i) => i.message),
        };
        if (parsed.success) {
          response = parsed.data;
          status = "completed";
        } else {
          status = "invalid";
          error = {
            type: "invalid_response",
            message: `Response failed schema validation: ${validation.errors[0] ?? "Invalid format"}`,
            rawText,
          };
        }
      } else {
        error = {
          type: result.status === 503 ? "network" : "http",
          status: result.status,
          message: result.error ?? "n8n workflow failed",
          rawText,
        };
      }
    } catch (err) {
      error = {
        type: err instanceof Error && err.name === "AbortError" ? "timeout" : "network",
        message: err instanceof Error ? err.message : "Analysis request failed",
      };
    }

    const durationMs = Math.round(performance.now() - started);
    const record = await prisma.analysisRun.create({
      data: {
        userId,
        runId,
        caseId: input.case_id,
        caseRecordId: caseRecord.id,
        status,
        caseSnapshot: json({
          student_name: caseRecord.studentName,
          company_name: caseRecord.companyName,
          drive_name: caseRecord.driveName,
          question: caseRecord.question,
          document_count: input.documents.length,
        }),
        request: json(input),
        response: response ? json(response) : Prisma.JsonNull,
        rawResponse: rawResponse !== null ? json(rawResponse) : Prisma.JsonNull,
        rawText,
        validation: validation ? json(validation) : Prisma.JsonNull,
        error: error ? json(error) : Prisma.JsonNull,
        startedAt,
        finishedAt: new Date(),
        durationMs,
        retryCount: retryOf ? 1 : 0,
      },
    });

    await activityService.record(userId, {
      type: status === "completed" ? "analysis_completed" : status === "invalid" ? "analysis_invalid" : "analysis_failed",
      title: status === "completed" ? "Analysis Completed" : status === "invalid" ? "Analysis Response Invalid" : "Analysis Failed",
      description: `${input.case_id} → ${status}`,
      href: `/results/${encodeURIComponent(input.case_id)}`,
    }, caseRecord.id);

    if (status !== "completed") {
      return {
        ok: false as const,
        status: (error as { status?: number } | null)?.status ?? 502,
        error: (error as { message?: string } | null)?.message ?? "Analysis failed",
        run: runToDto(record),
      };
    }
    return {
      ok: true as const,
      status: 200,
      data: response as { decision: string; evidence: string[] },
      rawData: rawResponse,
      rawText: rawText ?? "",
      validation: validation as { valid: boolean; errors: string[] },
      duration_ms: durationMs,
      run: runToDto(record),
    };
  },

  async list(userId: string, caseId?: string) {
    const runs = await prisma.analysisRun.findMany({
      where: { userId, ...(caseId ? { caseId: { equals: caseId, mode: "insensitive" } } : {}) },
      orderBy: { startedAt: "desc" },
      take: 500,
    });
    return runs.map(runToDto);
  },

  async get(userId: string, runId: string) {
    const run = await prisma.analysisRun.findFirst({ where: { userId, runId: { equals: runId, mode: "insensitive" } } });
    if (!run) throw new NotFoundError(`Analysis run "${runId}" was not found`);
    return runToDto(run);
  },

  async compare(userId: string, firstRunId: string, secondRunId: string) {
    const [first, second] = await Promise.all([this.get(userId, firstRunId), this.get(userId, secondRunId)]);
    return { first, second };
  },

  async retry(userId: string, runId: string) {
    const previous = await this.get(userId, runId);
    const request = previous.request as unknown as N8nPayload;
    if (!request?.case_id || !Array.isArray(request.documents)) {
      throw new ValidationError("The stored analysis request cannot be replayed");
    }
    return this.run(userId, request, runId);
  },
};
