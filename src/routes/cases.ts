import { Router } from "express";
import { caseController } from "../controllers/caseController";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import { requireAuth } from "../middleware/auth";
import { caseSchema, caseUpdateSchema, listQuerySchema } from "../validators/schemas";

export const caseRouter = Router();
caseRouter.use(requireAuth);

caseRouter.get("/stats", asyncHandler(caseController.stats));
caseRouter.get("/", validate(listQuerySchema, "query"), asyncHandler(caseController.list));
caseRouter.post("/", validate(caseSchema), asyncHandler(caseController.create));
caseRouter.get("/:caseId", asyncHandler(caseController.get));
caseRouter.patch("/:caseId", validate(caseUpdateSchema), asyncHandler(caseController.update));
caseRouter.delete("/:caseId", asyncHandler(caseController.remove));
caseRouter.post("/:caseId/duplicate", asyncHandler(caseController.duplicate));
