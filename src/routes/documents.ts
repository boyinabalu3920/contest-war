import { Router } from "express";
import multer from "multer";
import { documentController } from "../controllers/documentController";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import { requireAuth } from "../middleware/auth";
import { env } from "../config/env";
import { docSchema } from "../validators/schemas";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_BYTES, files: 1 },
});

export const documentRouter = Router();
documentRouter.use(requireAuth);

documentRouter.get("/all", asyncHandler(documentController.listAll));
documentRouter.get("/case/:caseId", asyncHandler(documentController.listForCase));
documentRouter.post("/case/:caseId", validate(docSchema), asyncHandler(documentController.create));
documentRouter.post("/upload/:caseId", upload.single("file"), asyncHandler(documentController.upload));
documentRouter.get("/:docId", asyncHandler(documentController.get));
documentRouter.patch("/:docId", validate(docSchema.partial()), asyncHandler(documentController.update));
documentRouter.delete("/:docId", asyncHandler(documentController.remove));
documentRouter.get("/:docId/versions", asyncHandler(documentController.versions));
documentRouter.get("/:docId/download", asyncHandler(documentController.download));
