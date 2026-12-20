import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { HttpError } from "../utils/errors";
import { logger } from "../utils/logger";

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: "Endpoint not found", code: "NOT_FOUND" });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Request validation failed",
      code: "VALIDATION_ERROR",
      details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "The uploaded file is too large"
        : `Upload failed (${err.code})`;
    res.status(400).json({ error: message, code: "UPLOAD_ERROR" });
    return;
  }

  // Prisma unique-constraint violation
  const prismaCode = (err as { code?: string } | null)?.code;
  if (prismaCode === "P2002") {
    res.status(409).json({ error: "A record with this identifier already exists", code: "CONFLICT" });
    return;
  }
  if (prismaCode === "P2025") {
    res.status(404).json({ error: "Resource not found", code: "NOT_FOUND" });
    return;
  }

  logger.error({ err, path: req.path, method: req.method }, "Unhandled request error");
  res.status(500).json({
    error: "An unexpected server error occurred",
    code: "INTERNAL_ERROR",
  });
}
