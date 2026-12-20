import { Router } from "express";
import multer from "multer";
import { env } from "../config/env";
import { recruitmentController } from "../controllers/recruitmentController";
import { asyncHandler } from "../middleware/asyncHandler";
import { requireAuth } from "../middleware/auth";
import { ValidationError } from "../utils/errors";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === "application/pdf" ||
      file.originalname.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      cb(new ValidationError("Only PDF resumes are accepted"));
      return;
    }
    cb(null, true);
  },
});

export const recruitmentRouter = Router();
recruitmentRouter.use(requireAuth);
recruitmentRouter.post(
  "/submit",
  upload.single("resume"),
  asyncHandler(recruitmentController.submit)
);
