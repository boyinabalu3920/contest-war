import type { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { analysisService } from "../services/analysisService";
import { callN8nWorkflow } from "../integrations/n8n";
import { currentUserId } from "../middleware/auth";

export const analysisController = {
  /** Full analysis: validates, calls n8n, persists the run, returns the decision. */
  async run(req: Request, res: Response) {
    const result = await analysisService.run(currentUserId(req), req.body);
    res.status(result.status).json(result.ok ? {
      ok: true,
      data: result.data,
      rawData: result.rawData,
      rawText: result.rawText,
      validation: result.validation,
      duration_ms: result.duration_ms,
      run_id: result.run.run_id,
    } : {
      ok: false,
      error: result.error,
      run_id: result.run.run_id,
    });
  },

  /** Forward-only proxy used by the existing Next.js /api/context-war route. */
  async forward(req: Request, res: Response) {
    const result = await callN8nWorkflow(req.body);
    if (!result.ok) {
      res.status(result.status >= 400 && result.status < 500 ? result.status : 502).json({
        error: result.error ?? "n8n workflow failed",
        code: "N8N_ERROR",
        rawText: result.rawText,
      });
      return;
    }
    let data: unknown;
    try {
      data = JSON.parse(result.rawText) as unknown;
    } catch {
      data = result.data;
    }
    res.json(data);
  },

  async list(req: Request, res: Response) {
    res.json({ runs: await analysisService.list(currentUserId(req), req.query.caseId as string | undefined) });
  },

  async get(req: Request, res: Response) {
    res.json(await analysisService.get(currentUserId(req), req.params.runId));
  },

  async compare(req: Request, res: Response) {
    res.json(await analysisService.compare(currentUserId(req), req.query.first as string, req.query.second as string));
  },

  async retry(req: Request, res: Response) {
    const result = await analysisService.retry(currentUserId(req), req.params.runId);
    res.status(result.status).json(result.ok ? { ok: true, data: result.data, run_id: result.run.run_id } : { ok: false, error: result.error, run_id: result.run.run_id });
  },

  async save(req: Request, res: Response) {
    // Persist a full client-built run (used by the unchanged AnalysisWorkspace via recordRun).
    const { runToDto } = await import("../services/mappers");
    const { prisma } = await import("../config/prisma");
    const body = req.body as Record<string, unknown>;
    const runId = String(body.run_id ?? "");
    const caseId = String(body.case_id ?? "");
    if (!runId || !caseId) {
      res.status(400).json({ error: "run_id and case_id are required", code: "VALIDATION_ERROR" });
      return;
    }
    const json = (v: unknown) => JSON.parse(JSON.stringify(v ?? null)) as Prisma.InputJsonValue;
    const record = await prisma.analysisRun.upsert({
      where: { userId_runId: { userId: currentUserId(req), runId } },
      create: {
        userId: currentUserId(req),
        runId,
        caseId,
        status: body.response ? "completed" : body.error ? "failed" : "pending",
        caseSnapshot: body.case_snapshot ? json(body.case_snapshot) : Prisma.JsonNull,
        request: json(body.request ?? { case_id: caseId, question: "", documents: [] }),
        response: body.response ? json(body.response) : Prisma.JsonNull,
        rawResponse: body.raw_response !== undefined ? json(body.raw_response) : Prisma.JsonNull,
        rawText: typeof body.raw_text === "string" ? body.raw_text : null,
        validation: body.validation ? json(body.validation) : Prisma.JsonNull,
        error: body.error ? json(body.error) : Prisma.JsonNull,
        startedAt: body.started_at ? new Date(String(body.started_at)) : new Date(),
        finishedAt: body.finished_at ? new Date(String(body.finished_at)) : null,
        durationMs: typeof body.duration_ms === "number" ? Math.round(body.duration_ms) : null,
      },
      update: {
        status: body.response ? "completed" : body.error ? "failed" : "pending",
        response: body.response ? json(body.response) : Prisma.JsonNull,
        rawResponse: body.raw_response !== undefined ? json(body.raw_response) : Prisma.JsonNull,
        rawText: typeof body.raw_text === "string" ? body.raw_text : null,
        validation: body.validation ? json(body.validation) : Prisma.JsonNull,
        error: body.error ? json(body.error) : Prisma.JsonNull,
        finishedAt: body.finished_at ? new Date(String(body.finished_at)) : null,
        durationMs: typeof body.duration_ms === "number" ? Math.round(body.duration_ms) : null,
      },
    });
    res.status(201).json(runToDto(record));
  },
};
