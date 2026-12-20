import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { prisma as db } from "../config/prisma";
import { NotFoundError } from "../utils/errors";
import { draftToDto } from "./mappers";
import type { CaseDraft } from "@prisma/client";

type DraftInput = {
  step: 1 | 2 | 3;
  case_id: string;
  student_name: string;
  company_name: string;
  drive_name: string;
  question: string;
  documents: unknown[];
  saved_at: string;
};

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;
}

export const draftService = {
  async get(userId: string, key = "default") {
    const draft = await prisma.caseDraft.findUnique({ where: { userId_draftKey: { userId, draftKey: key } } });
    return draft ? draftToDto(draft) : null;
  },

  async save(userId: string, input: DraftInput, key = "default", expectedUpdatedAt?: string) {
    const payload = json(input);
    const existing = await db.caseDraft.findUnique({ where: { userId_draftKey: { userId, draftKey: key } } });

    // Optimistic concurrency: reject a stale autosave instead of overwriting newer data.
    if (expectedUpdatedAt && existing && existing.updatedAt.toISOString() !== expectedUpdatedAt) {
      return { conflict: true as const, draft: draftToDto(existing) };
    }

    const draft = await db.caseDraft.upsert({
      where: { userId_draftKey: { userId, draftKey: key } },
      create: {
        userId,
        draftKey: key,
        step: input.step,
        caseId: input.case_id,
        payload,
        savedAt: new Date(input.saved_at),
      },
      update: {
        step: input.step,
        caseId: input.case_id,
        payload,
        savedAt: new Date(input.saved_at),
      },
    });
    return { conflict: false as const, draft: draftToDto(draft), updated_at: draft.updatedAt.toISOString() };
  },

  async remove(userId: string, key = "default") {
    await prisma.caseDraft.deleteMany({ where: { userId, draftKey: key } });
    return { deleted: true };
  },

  async list(userId: string): Promise<CaseDraft[]> {
    return prisma.caseDraft.findMany({ where: { userId }, orderBy: { updatedAt: "desc" } });
  },

  async assertFound(userId: string, key: string) {
    const draft = await prisma.caseDraft.findUnique({ where: { userId_draftKey: { userId, draftKey: key } } });
    if (!draft) throw new NotFoundError("Draft not found");
    return draftToDto(draft);
  },
};
