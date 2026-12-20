import { Router } from "express";
import { analysisController } from "../controllers/analysisController";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import { requireAuth } from "../middleware/auth";
import { analysisRequestSchema } from "../validators/schemas";

export const analysisRouter = Router();
analysisRouter.use(requireAuth);

analysisRouter.get("/", asyncHandler(analysisController.list));
analysisRouter.post("/run", validate(analysisRequestSchema), asyncHandler(analysisController.run));
analysisRouter.post("/forward", validate(analysisRequestSchema), asyncHandler(analysisController.forward));
analysisRouter.post("/save", asyncHandler(analysisController.save));
analysisRouter.get("/compare", asyncHandler(analysisController.compare));
analysisRouter.get("/:runId", asyncHandler(analysisController.get));
analysisRouter.post("/:runId/retry", asyncHandler(analysisController.retry));
