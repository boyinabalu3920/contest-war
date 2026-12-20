import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { NotFoundError } from "../utils/errors";
import { fileStorage } from "../storage/fileStorage";
import { docToDto } from "./mappers";
import { caseService, type CaseInput } from "./caseService";

type DocInput = CaseInput["documents"][number];

export interface UploadInput extends DocInput {
  file?: { originalName: string; mimeType: string; size: number; buffer: Buffer };
}

export const documentService = {
  async listForCase(userId: string, caseId: string) {
    const record = await prisma.case.findFirst({
      where: { userId, caseId: { equals: caseId, mode: "insensitive" } },
      include: { documents: { orderBy: { docId: "asc" } } },
    });
    if (!record) throw new NotFoundError(`Case "${caseId}" was not found`);
    return record.documents.map(docToDto);
  },

  async listAll(userId: string) {
    const docs = await prisma.document.findMany({
      where: { userId },
      include: { caseRecord: { select: { caseId: true, studentName: true, companyName: true, isDemo: true } } },
      orderBy: [{ caseRecordId: "asc" }, { docId: "asc" }],
    });
    return docs.map((doc) => ({
      ...docToDto(doc),
      case_id: doc.caseRecord.caseId,
      student_name: doc.caseRecord.studentName,
      company_name: doc.caseRecord.companyName,
      is_demo: doc.caseRecord.isDemo,
    }));
  },

  async get(userId: string, docId: string) {
    const doc = await prisma.document.findFirst({ where: { userId, docId: { equals: docId, mode: "insensitive" } } });
    if (!doc) throw new NotFoundError(`Document "${docId}" was not found`);
    return docToDto(doc);
  },

  async create(userId: string, caseId: string, input: UploadInput) {
    const record = await prisma.case.findFirst({
      where: { userId, caseId: { equals: caseId, mode: "insensitive" } },
    });
    if (!record) throw new NotFoundError(`Case "${caseId}" was not found`);

    let stored = null;
    if (input.file) stored = await fileStorage.save(userId, input.file);

    try {
      const doc = await prisma.$transaction(async (tx) => {
        const created = await tx.document.create({
          data: {
            userId,
            caseRecordId: record.id,
            docId: input.id,
            title: input.title,
            type: input.type,
            content: input.content,
            authorityLevel: input.authority_level,
            status: input.status,
            correctsDocumentId: input.corrects_document_id ?? null,
            relatedDocumentId: input.related_document_id ?? null,
            ...(stored
              ? {
                  filePath: stored.relativePath,
                  originalName: stored.originalName,
                  mimeType: stored.mimeType,
                  sizeBytes: stored.sizeBytes,
                }
              : {}),
          },
        });
        await tx.documentVersion.create({
          data: {
            userId,
            documentId: created.id,
            version: 1,
            title: created.title,
            content: created.content,
            type: created.type,
            snapshot: docToDto(created) as Prisma.InputJsonValue,
          },
        });
        return created;
      });
      return docToDto(doc);
    } catch (error) {
      await fileStorage.remove(stored?.relativePath ?? null);
      throw error;
    }
  },

  async update(userId: string, caseId: string, docId: string, input: Partial<DocInput>) {
    const parent = await prisma.case.findFirst({
      where: { userId, caseId: { equals: caseId, mode: "insensitive" } },
    });
    if (!parent) throw new NotFoundError(`Case "${caseId}" was not found`);
    const existing = await prisma.document.findFirst({
      where: { userId, caseRecordId: parent.id, docId: { equals: docId, mode: "insensitive" } },
    });
    if (!existing) throw new NotFoundError(`Document "${docId}" was not found`);

    const doc = await prisma.$transaction(async (tx) => {
      const updated = await tx.document.update({
        where: { id: existing.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.content !== undefined ? { content: input.content } : {}),
          ...(input.authority_level !== undefined ? { authorityLevel: input.authority_level } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.corrects_document_id !== undefined ? { correctsDocumentId: input.corrects_document_id || null } : {}),
          ...(input.related_document_id !== undefined ? { relatedDocumentId: input.related_document_id || null } : {}),
        },
      });
      const changed =
        updated.title !== existing.title ||
        updated.content !== existing.content ||
        updated.type !== existing.type ||
        updated.status !== existing.status;
      if (changed) {
        await tx.documentVersion.create({
          data: {
            userId,
            documentId: existing.id,
            version: existing.version + 1,
            title: updated.title,
            content: updated.content,
            type: updated.type,
            snapshot: docToDto(updated) as Prisma.InputJsonValue,
          },
        });
        await tx.document.update({ where: { id: existing.id }, data: { version: { increment: 1 } } });
      }
      return updated;
    });
    return docToDto(doc);
  },

  async remove(userId: string, caseId: string, docId: string) {
    const parent = await prisma.case.findFirst({
      where: { userId, caseId: { equals: caseId, mode: "insensitive" } },
    });
    if (!parent) throw new NotFoundError(`Case "${caseId}" was not found`);
    const doc = await prisma.document.findFirst({
      where: { userId, caseRecordId: parent.id, docId: { equals: docId, mode: "insensitive" } },
    });
    if (!doc) throw new NotFoundError(`Document "${docId}" was not found`);
    await prisma.document.delete({ where: { id: doc.id } });
    await fileStorage.remove(doc.filePath);
    return { deleted: true, case_id: caseId, doc_id: docId };
  },

  async updateById(userId: string, docId: string, input: Partial<DocInput>) {
    const existing = await prisma.document.findFirst({ where: { userId, docId: { equals: docId, mode: "insensitive" } } });
    if (!existing) throw new NotFoundError(`Document "${docId}" was not found`);
    const parent = await prisma.case.findUnique({ where: { id: existing.caseRecordId } });
    if (!parent || parent.userId !== userId) throw new NotFoundError(`Case for document "${docId}" was not found`);
    return this.update(userId, parent.caseId, docId, input);
  },

  async removeById(userId: string, docId: string) {
    const existing = await prisma.document.findFirst({ where: { userId, docId: { equals: docId, mode: "insensitive" } } });
    if (!existing) throw new NotFoundError(`Document "${docId}" was not found`);
    const parent = await prisma.case.findUnique({ where: { id: existing.caseRecordId } });
    if (!parent || parent.userId !== userId) throw new NotFoundError(`Case for document "${docId}" was not found`);
    return this.remove(userId, parent.caseId, docId);
  },

  async versions(userId: string, docId: string) {
    const doc = await prisma.document.findFirst({ where: { userId, docId: { equals: docId, mode: "insensitive" } } });
    if (!doc) throw new NotFoundError(`Document "${docId}" was not found`);
    const versions = await prisma.documentVersion.findMany({
      where: { userId, documentId: doc.id },
      orderBy: { version: "desc" },
    });
    return versions.map((v) => ({
      id: v.id,
      version: v.version,
      title: v.title,
      type: v.type,
      content: v.content,
      snapshot: v.snapshot,
      created_at: v.createdAt.toISOString(),
    }));
  },

  async download(userId: string, docId: string) {
    const doc = await prisma.document.findFirst({ where: { userId, docId: { equals: docId, mode: "insensitive" } } });
    if (!doc || !doc.filePath) throw new NotFoundError("No uploaded file is attached to this document");
    return {
      buffer: await fileStorage.read(doc.filePath),
      originalName: doc.originalName ?? doc.docId,
      mimeType: doc.mimeType ?? "application/octet-stream",
    };
  },
};
