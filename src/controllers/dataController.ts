import type { Request, Response } from "express";
import { activityService } from "../services/activityService";
import { settingsService } from "../services/settingsService";
import { draftService } from "../services/draftService";
import { testingService } from "../services/testingService";
import { rulesService } from "../services/rulesService";
import { dataService } from "../services/dataService";
import { currentUserId } from "../middleware/auth";

export const dataController = {
  // ---- Activity ----
  async listActivity(req: Request, res: Response) {
    res.json({
      activity: await activityService.list(currentUserId(req), {
        type: req.query.type as string | undefined,
        unreadOnly: req.query.unreadOnly === "true",
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      }),
    });
  },
  async addActivity(req: Request, res: Response) {
    res.status(201).json(await activityService.record(currentUserId(req), req.body));
  },
  async markAllActivityRead(req: Request, res: Response) {
    res.json({ activity: await activityService.markAllRead(currentUserId(req)) });
  },
  async markActivityRead(req: Request, res: Response) {
    res.json(await activityService.markRead(currentUserId(req), req.params.eventId));
  },
  async removeActivity(req: Request, res: Response) {
    res.json(await activityService.remove(currentUserId(req), req.params.eventId));
  },

  // ---- Settings ----
  async getSettings(req: Request, res: Response) {
    res.json(await settingsService.get(currentUserId(req)));
  },
  async saveSettings(req: Request, res: Response) {
    res.json(await settingsService.save(currentUserId(req), req.body));
  },
  async removeSettings(req: Request, res: Response) {
    res.json(await settingsService.remove(currentUserId(req)));
  },

  // ---- Drafts ----
  async listDrafts(req: Request, res: Response) {
    res.json({ drafts: await draftService.list(currentUserId(req)) });
  },
  async getDraft(req: Request, res: Response) {
    const key = (req.params.key as string) || "default";
    const draft = await draftService.get(currentUserId(req), key);
    if (!draft) {
      res.status(404).json({ error: "Draft not found", code: "NOT_FOUND" });
      return;
    }
    res.json({ ...draft, updated_at: (await draftService.list(currentUserId(req)))[0]?.updatedAt?.toISOString() });
  },
  async saveDraft(req: Request, res: Response) {
    const key = (req.params.key as string) || "default";
    const expected = (req.header("If-Match") ?? undefined) as string | undefined;
    const result = await draftService.save(currentUserId(req), req.body, key, expected);
    if (result.conflict) {
      res.status(409).json({
        error: "A newer draft was saved elsewhere. Reload before saving again.",
        code: "DRAFT_CONFLICT",
        draft: result.draft,
      });
      return;
    }
    res.json(result);
  },
  async removeDraft(req: Request, res: Response) {
    res.json(await draftService.remove(currentUserId(req), (req.params.key as string) || "default"));
  },

  // ---- Test results ----
  async listTests(req: Request, res: Response) {
    res.json({ results: await testingService.list(currentUserId(req)) });
  },
  async saveTest(req: Request, res: Response) {
    res.json(await testingService.save(currentUserId(req), { ...req.body, testId: req.params.testId }));
  },
  async replaceTests(req: Request, res: Response) {
    res.json({ results: await testingService.replaceAll(currentUserId(req), req.body.results ?? req.body ?? []) });
  },
  async resetTests(req: Request, res: Response) {
    res.json(await testingService.reset(currentUserId(req)));
  },
  async removeTest(req: Request, res: Response) {
    res.json(await testingService.remove(currentUserId(req), req.params.testId));
  },

  // ---- Verification rules ----
  async listRules(req: Request, res: Response) {
    res.json({ rules: await rulesService.list(currentUserId(req), req.query.active === "true") });
  },
  async createRule(req: Request, res: Response) {
    res.status(201).json(await rulesService.create(currentUserId(req), req.body));
  },
  async updateRule(req: Request, res: Response) {
    res.json(await rulesService.update(currentUserId(req), req.params.code, req.body));
  },
  async ruleHistory(req: Request, res: Response) {
    res.json({ history: await rulesService.history(currentUserId(req), req.params.code) });
  },
  async removeRule(req: Request, res: Response) {
    res.json(await rulesService.remove(currentUserId(req), req.params.code));
  },

  // ---- Import / export / migration / backup ----
  async exportAll(req: Request, res: Response) {
    const bundle = await dataService.exportAll(currentUserId(req));
    res.setHeader("Content-Disposition", `attachment; filename="context-war-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json(bundle);
  },
  async importAll(req: Request, res: Response) {
    const mode = (req.body?.mode ?? "merge") as "merge" | "replace";
    res.json(await dataService.importAll(currentUserId(req), req.body, mode));
  },
  async migrate(req: Request, res: Response) {
    res.json(await dataService.migrateLegacy(currentUserId(req), req.body));
  },
  async clearDemo(req: Request, res: Response) {
    res.json(await dataService.clearDemo(currentUserId(req)));
  },
  async reset(req: Request, res: Response) {
    res.json(await dataService.resetAll(currentUserId(req)));
  },

  // ---- Scoring helper used by Testing Center (real calculation, no fabricated pass) ----
  async score(req: Request, res: Response) {
    const { expectedDecision, expectedEvidence, actualDecision, actualEvidence } = req.body as Record<string, unknown>;
    const { calculateTestScore } = await import("../services/testingService");
    res.json(calculateTestScore(
      String(expectedDecision ?? ""),
      Array.isArray(expectedEvidence) ? expectedEvidence.map(String) : [],
      actualDecision ? String(actualDecision) : undefined,
      Array.isArray(actualEvidence) ? actualEvidence.map(String) : undefined
    ));
  },
};
