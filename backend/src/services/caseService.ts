import { Prisma, type DocType, type AuthorityLevel, type DocStatus } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ConflictError, NotFoundError } from "../utils/errors";
import { caseToDto } from "./mappers";

export interface CaseInput {
  case_id: string;
  student_name: string;
  company_name: string;
  drive_name: string;
  question: string;
  documents: Array<{
    id: string;
    title: string;
    type: DocType;
    content: string;
    authority_level: AuthorityLevel;
    status: DocStatus;
    corrects_document_id?: string | null;
    related_document_id?: string | null;
  }>;
  is_demo?: boolean;
}

const includeDocs = { documents: { orderBy: { docId: "asc" } } } as const;

function docData(userId: string, caseRecordId: string, doc: CaseInput["documents"][number]) {
  return {
    userId,
    caseRecordId,
    docId: doc.id,
    title: doc.title,
    type: doc.type,
    content: doc.content,
    authorityLevel: doc.authority_level,
    status: doc.status,
    correctsDocumentId: doc.corrects_document_id ?? null,
    relatedDocumentId: doc.related_document_id ?? null,
  };
}

export const caseService = {
  async list(
    userId: string,
    options: {
      search?: string;
      company?: string;
      status?: string;
      sort?: "created_at" | "updated_at" | "case_id" | "student_name" | "company_name";
      order?: "asc" | "desc";
      page?: number;
      pageSize?: number;
    } = {}
  ) {
    const where: Prisma.CaseWhereInput = { userId };
    if (options.search) {
      const search = options.search;
      where.OR = [
        { caseId: { contains: search, mode: "insensitive" } },
        { studentName: { contains: search, mode: "insensitive" } },
        { companyName: { contains: search, mode: "insensitive" } },
        { driveName: { contains: search, mode: "insensitive" } },
        { question: { contains: search, mode: "insensitive" } },
      ];
    }
    if (options.company) where.companyName = { contains: options.company, mode: "insensitive" };
    if (options.status === "demo") where.isDemo = true;
    if (options.status === "production") where.isDemo = false;

    const sortField =
      options.sort === "case_id" ? "caseId"
      : options.sort === "student_name" ? "studentName"
      : options.sort === "company_name" ? "companyName"
      : options.sort === "updated_at" ? "updatedAt"
      : "createdAt";
    const order: Prisma.SortOrder = options.order === "asc" ? "asc" : "desc";
    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 100;

    const [rows, total] = await prisma.$transaction([
      prisma.case.findMany({
        where,
        include: includeDocs,
        orderBy: { [sortField]: order },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.case.count({ where }),
    ]);

    return { cases: rows.map(caseToDto), total, page, pageSize };
  },

  async getById(userId: string, caseId: string) {
    const record = await prisma.case.findFirst({
      where: { userId, caseId: { equals: caseId, mode: "insensitive" } },
      include: includeDocs,
    });
    if (!record) throw new NotFoundError(`Case "${caseId}" was not found`);
    return caseToDto(record);
  },

  async create(userId: string, input: CaseInput) {
    const exists = await prisma.case.findFirst({
      where: { userId, caseId: { equals: input.case_id, mode: "insensitive" } },
    });
    if (exists) throw new ConflictError(`Case "${input.case_id}" already exists`);

    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.case.create({
        data: {
          userId,
          caseId: input.case_id,
          studentName: input.student_name,
          companyName: input.company_name,
          driveName: input.drive_name,
          question: input.question,
          isDemo: input.is_demo ?? false,
        },
      });
      for (const doc of input.documents) {
        await tx.document.create({ data: docData(userId, created.id, doc) });
      }
      return tx.case.findUniqueOrThrow({ where: { id: created.id }, include: includeDocs });
    });
    return caseToDto(record);
  },

  async update(userId: string, caseId: string, input: Partial<CaseInput>) {
    const existing = await prisma.case.findFirst({
      where: { userId, caseId: { equals: caseId, mode: "insensitive" } },
      include: { documents: true },
    });
    if (!existing) throw new NotFoundError(`Case "${caseId}" was not found`);

    const record = await prisma.$transaction(async (tx) => {
      if (input.case_id && input.case_id.toLowerCase() !== existing.caseId.toLowerCase()) {
        const collision = await tx.case.findFirst({
          where: { userId, caseId: { equals: input.case_id, mode: "insensitive" } },
        });
        if (collision) throw new ConflictError(`Case "${input.case_id}" already exists`);
      }

      await tx.case.update({
        where: { id: existing.id },
        data: {
          caseId: input.case_id ?? existing.caseId,
          studentName: input.student_name ?? existing.studentName,
          companyName: input.company_name ?? existing.companyName,
          driveName: input.drive_name ?? existing.driveName,
          question: input.question ?? existing.question,
          ...(input.is_demo !== undefined ? { isDemo: input.is_demo } : {}),
        },
      });

      if (input.documents) {
        const incoming = new Map(input.documents.map((doc) => [doc.id, doc]));
        for (const doc of existing.documents) {
          const next = incoming.get(doc.docId);
          if (!next) {
            await tx.document.delete({ where: { id: doc.id } });
            continue;
          }
          const changed = next.title !== doc.title || next.content !== doc.content || next.type !== doc.type;
          await tx.document.update({
            where: { id: doc.id },
            data: {
              title: next.title,
              type: next.type,
              content: next.content,
              authorityLevel: next.authority_level,
              status: next.status,
              correctsDocumentId: next.corrects_document_id ?? null,
              relatedDocumentId: next.related_document_id ?? null,
            },
          });
          if (changed) {
            await tx.documentVersion.create({
              data: {
                userId,
                documentId: doc.id,
                version: doc.version + 1,
                title: doc.title,
                content: doc.content,
                type: doc.type,
                snapshot: {
                  id: doc.docId,
                  title: doc.title,
                  type: doc.type,
                  content: doc.content,
                  authority_level: doc.authorityLevel,
                  status: doc.status,
                } as Prisma.InputJsonValue,
              },
            });
            await tx.document.update({ where: { id: doc.id }, data: { version: { increment: 1 } } });
          }
          incoming.delete(doc.docId);
        }
        for (const doc of incoming.values()) {
          await tx.document.create({ data: docData(userId, existing.id, doc) });
        }
      }
      return tx.case.findUniqueOrThrow({ where: { id: existing.id }, include: includeDocs });
    });
    return caseToDto(record);
  },

  async duplicate(userId: string, caseId: string) {
    const source = await prisma.case.findFirst({
      where: { userId, caseId: { equals: caseId, mode: "insensitive" } },
      include: { documents: true },
    });
    if (!source) throw new NotFoundError(`Case "${caseId}" was not found`);

    let newCaseId = `${source.caseId}-COPY`;
    let suffix = 1;
    while (await prisma.case.findFirst({ where: { userId, caseId: newCaseId } })) {
      suffix += 1;
      newCaseId = `${source.caseId}-COPY-${suffix}`;
    }

    const record = await prisma.$transaction(async (tx) => {
      const copy = await tx.case.create({
        data: {
          userId,
          caseId: newCaseId,
          studentName: source.studentName,
          companyName: source.companyName,
          driveName: source.driveName,
          question: source.question,
          isDemo: false,
        },
      });
      for (const doc of source.documents) {
        await tx.document.create({
          data: {
            userId,
            caseRecordId: copy.id,
            docId: doc.docId,
            title: doc.title,
            type: doc.type,
            content: doc.content,
            authorityLevel: doc.authorityLevel,
            status: doc.status,
            correctsDocumentId: doc.correctsDocumentId,
            relatedDocumentId: doc.relatedDocumentId,
          },
        });
      }
      return tx.case.findUniqueOrThrow({ where: { id: copy.id }, include: includeDocs });
    });
    return caseToDto(record);
  },

  async remove(userId: string, caseId: string) {
    const existing = await prisma.case.findFirst({ where: { userId, caseId: { equals: caseId, mode: "insensitive" } } });
    if (!existing) throw new NotFoundError(`Case "${caseId}" was not found`);
    await prisma.$transaction(async (tx) => {
      // History is preserved: runs/activities keep their snapshot but lose the hard link.
      await tx.analysisRun.updateMany({ where: { userId, caseRecordId: existing.id }, data: { caseRecordId: null } });
      await tx.activityLog.updateMany({ where: { userId, caseRecordId: existing.id }, data: { caseRecordId: null } });
      await tx.caseDraft.deleteMany({ where: { userId, caseId: existing.caseId } });
      await tx.case.delete({ where: { id: existing.id } });
    });
    return { case_id: caseId, deleted: true };
  },

  async stats(userId: string) {
    const [totalCases, demoCases, totalRuns, documents] = await prisma.$transaction([
      prisma.case.count({ where: { userId } }),
      prisma.case.count({ where: { userId, isDemo: true } }),
      prisma.analysisRun.count({ where: { userId } }),
      prisma.document.groupBy({ by: ["type"], where: { userId }, orderBy: { type: "asc" }, _count: true }),
    ]);
    const decisions = await prisma.analysisRun.findMany({
      where: { userId, status: "completed" },
      select: { response: true },
    });
    const counts = { eligible: 0, ineligible: 0, insufficient_info: 0 };
    for (const run of decisions) {
      const decision = (run.response as { decision?: string } | null)?.decision;
      if (decision === "eligible" || decision === "ineligible" || decision === "insufficient_info") {
        counts[decision] += 1;
      }
    }
    return {
      total_cases: totalCases,
      demo_cases: demoCases,
      production_cases: totalCases - demoCases,
      total_documents: documents.reduce((sum, row) => sum + Number(row._count), 0),
      documents_by_type: Object.fromEntries(documents.map((row) => [row.type, Number(row._count)])),
      total_runs: totalRuns,
      decisions: counts,
    };
  },
};
