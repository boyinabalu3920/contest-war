import { Router } from "express";
import { dataController } from "../controllers/dataController";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import { requireAuth, requireRole } from "../middleware/auth";
import {
  activitySchema,
  settingsSchema,
  draftSchema,
  ruleSchema,
  migrationSchema,
  exportImportSchema,
} from "../validators/schemas";
import { z } from "zod";

export const dataRouter = Router();
dataRouter.use(requireAuth);

// Activity
dataRouter.get("/activity", asyncHandler(dataController.listActivity));
dataRouter.post("/activity", validate(activitySchema), asyncHandler(dataController.addActivity));
dataRouter.patch("/activity/read-all", asyncHandler(dataController.markAllActivityRead));
dataRouter.patch("/activity/:eventId/read", asyncHandler(dataController.markActivityRead));
dataRouter.delete("/activity/:eventId", asyncHandler(dataController.removeActivity));

// Settings
dataRouter.get("/settings", asyncHandler(dataController.getSettings));
dataRouter.put("/settings", validate(settingsSchema), asyncHandler(dataController.saveSettings));
dataRouter.delete("/settings", asyncHandler(dataController.removeSettings));

// Drafts
dataRouter.get("/drafts", asyncHandler(dataController.listDrafts));
dataRouter.get("/drafts/:key", asyncHandler(dataController.getDraft));
dataRouter.put("/drafts/:key", validate(draftSchema), asyncHandler(dataController.saveDraft));
dataRouter.delete("/drafts/:key", asyncHandler(dataController.removeDraft));

// Test results
dataRouter.get("/test-results", asyncHandler(dataController.listTests));
dataRouter.put("/test-results", asyncHandler(dataController.replaceTests));
dataRouter.post("/test-results/reset", asyncHandler(dataController.resetTests));
dataRouter.put("/test-results/:testId", validate(z.object({
  status: z.enum(["NOT_RUN", "RUNNING", "PASS", "FAIL", "ERROR"]).optional(),
  executedAt: z.string().optional(),
  result: z.record(z.unknown()).optional(),
})), asyncHandler(dataController.saveTest));
dataRouter.delete("/test-results/:testId", asyncHandler(dataController.removeTest));

// Verification rules (read for all authenticated; writes require reviewer/admin)
dataRouter.get("/rules", asyncHandler(dataController.listRules));
dataRouter.get("/rules/:code/history", asyncHandler(dataController.ruleHistory));
dataRouter.post("/rules", requireRole("ADMIN", "REVIEWER"), validate(ruleSchema), asyncHandler(dataController.createRule));
dataRouter.patch("/rules/:code", requireRole("ADMIN", "REVIEWER"), validate(ruleSchema.partial()), asyncHandler(dataController.updateRule));
dataRouter.delete("/rules/:code", requireRole("ADMIN"), asyncHandler(dataController.removeRule));

// Import / export / migration / backup
dataRouter.get("/export", asyncHandler(dataController.exportAll));
dataRouter.post("/import", validate(exportImportSchema), asyncHandler(dataController.importAll));
dataRouter.post("/migrate", validate(migrationSchema), asyncHandler(dataController.migrate));
dataRouter.post("/clear-demo", asyncHandler(dataController.clearDemo));
dataRouter.post("/reset", requireRole("ADMIN", "REVIEWER"), asyncHandler(dataController.reset));

// Scoring helper (real computation used by the Testing Center)
dataRouter.post("/score", asyncHandler(dataController.score));
