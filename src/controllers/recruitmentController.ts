import type { Request, Response } from "express";
import { currentUserId } from "../middleware/auth";
import { submitResumeToN8n } from "../services/recruitmentService";
import { ValidationError } from "../utils/errors";

function field(req: Request, name: string): string {
  const value = req.body?.[name];
  return typeof value === "string" ? value.trim() : "";
}

export const recruitmentController = {
  async submit(req: Request, res: Response): Promise<void> {
    const file = req.file;
    if (!file) throw new ValidationError("A PDF resume file is required");

    const caseId = field(req, "case_id");
    const studentName = field(req, "student_name");
    const companyName = field(req, "company_name");
    const driveName = field(req, "drive_name");
    const question = field(req, "question");

    if (!caseId || !studentName || !companyName || !driveName || !question) {
      throw new ValidationError(
        "case_id, student_name, company_name, drive_name and question are required"
      );
    }

    const result = await submitResumeToN8n({
      caseId,
      studentName,
      companyName,
      driveName,
      question,
      userId: currentUserId(req),
      file: {
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        buffer: file.buffer,
      },
    });

    res.json(result);
  },
};
