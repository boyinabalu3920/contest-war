import type { Request, Response } from "express";
import { documentService } from "../services/documentService";
import { currentUserId } from "../middleware/auth";

export const documentController = {
  async listAll(req: Request, res: Response) {
    res.json({ documents: await documentService.listAll(currentUserId(req)) });
  },

  async listForCase(req: Request, res: Response) {
    res.json({ documents: await documentService.listForCase(currentUserId(req), req.params.caseId) });
  },

  async get(req: Request, res: Response) {
    res.json(await documentService.get(currentUserId(req), req.params.docId));
  },

  async create(req: Request, res: Response) {
    res.status(201).json(await documentService.create(currentUserId(req), req.params.caseId, req.body));
  },

  async upload(req: Request, res: Response) {
    const file = req.file;
    const metadata = JSON.parse((req.body.metadata as string) ?? "{}") as Record<string, unknown>;
    const input = {
      id: String(metadata.id ?? ""),
      title: String(metadata.title ?? file?.originalname ?? "Uploaded document"),
      type: (metadata.type ?? "other") as never,
      content: String(metadata.content ?? ""),
      authority_level: (metadata.authority_level ?? "medium") as never,
      status: (metadata.status ?? "active") as never,
      corrects_document_id: metadata.corrects_document_id ? String(metadata.corrects_document_id) : null,
      related_document_id: metadata.related_document_id ? String(metadata.related_document_id) : null,
      file: file
        ? { originalName: file.originalname, mimeType: file.mimetype, size: file.size, buffer: file.buffer }
        : undefined,
    };
    res.status(201).json(await documentService.create(currentUserId(req), req.params.caseId, input as never));
  },

  async update(req: Request, res: Response) {
    res.json(await documentService.updateById(currentUserId(req), req.params.docId, req.body));
  },

  async remove(req: Request, res: Response) {
    res.json(await documentService.removeById(currentUserId(req), req.params.docId));
  },

  async versions(req: Request, res: Response) {
    res.json({ versions: await documentService.versions(currentUserId(req), req.params.docId) });
  },

  async download(req: Request, res: Response) {
    const file = await documentService.download(currentUserId(req), req.params.docId);
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.originalName)}"`);
    res.send(file.buffer);
  },
};
