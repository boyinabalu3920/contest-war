import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { NotFoundError } from "../utils/errors";
import { testResultToDto } from "./mappers";
import type { z } from "zod";
import type { testResultSchema } from "../validators/schemas";

type TestResultInput = z.infer<typeof testResultSchema>;

export function calculateTestScore(
  expectedDecision: string,
  expectedEvidence: string[],
  actualDecision?: string,
  actualEvidence?: string[]
) {
  const expectedSet = new Set(expectedEvidence.map((e) => e.trim()));
  const submitted = Array.from(new Set((actualEvidence ?? []).map((e) => e.trim()).filter(Boolean)));
  const matching = submitted.filter((id) => expectedSet.has(id)).length;
  const denominator = submitted.length + expectedSet.size;
  const evidenceScore = denominator > 0 ? Math.round((120 * matching) / denominator * 100) / 100 : 0;
  const decisionScore = actualDecision === expectedDecision ? 40 : 0;
  return {
    matchingCount: matching,
    submittedCount: submitted.length,
    expectedCount: expectedSet.size,
    evidenceScore,
    decisionScore,
    totalScore: Math.round((decisionScore + evidenceScore) * 100) / 100,
  };
}

export const testingService = {
  async list(userId: string) {
    const results = await prisma.testResult.findMany({ where: { userId }, orderBy: { testId: "asc" } });
    return results.map(testResultToDto);
  },

  async save(userId: string, input: TestResultInput) {
    const result = await prisma.testResult.upsert({
      where: { userId_testId: { userId, testId: input.testId } },
      create: {
        userId,
        testId: input.testId,
        status: input.status,
        result: JSON.parse(JSON.stringify(input.result)) as Prisma.InputJsonValue,
        executedAt: input.executedAt ? new Date(input.executedAt) : null,
      },
      update: {
        status: input.status,
        result: JSON.parse(JSON.stringify(input.result)) as Prisma.InputJsonValue,
        ...(input.executedAt ? { executedAt: new Date(input.executedAt) } : {}),
      },
    });
    return testResultToDto(result);
  },

  async replaceAll(userId: string, results: TestResultInput[]) {
    await prisma.$transaction([
      prisma.testResult.deleteMany({ where: { userId } }),
      ...results.map((input) =>
        prisma.testResult.create({
          data: {
            userId,
            testId: input.testId,
            status: input.status,
            result: JSON.parse(JSON.stringify(input.result)) as Prisma.InputJsonValue,
            executedAt: input.executedAt ? new Date(input.executedAt) : null,
          },
        })
      ),
    ]);
    return this.list(userId);
  },

  async reset(userId: string) {
    await prisma.testResult.deleteMany({ where: { userId } });
    return { reset: true };
  },

  async remove(userId: string, testId: string) {
    const existing = await prisma.testResult.findFirst({ where: { userId, testId } });
    if (!existing) throw new NotFoundError(`Test result "${testId}" was not found`);
    await prisma.testResult.delete({ where: { id: existing.id } });
    return { deleted: true };
  },
};
