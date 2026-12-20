import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ConflictError, NotFoundError } from "../utils/errors";
import type { z } from "zod";
import type { ruleSchema } from "../validators/schemas";

type RuleInput = z.infer<typeof ruleSchema>;

export const DEFAULT_RULES: RuleInput[] = [
  {
    code: "final_policy_precedence",
    title: "Final policy replaces draft",
    body: "When a Final Policy exists, any earlier Draft Policy is superseded and must not override the approved criteria.",
    badge: "Precedence",
    category: "policy",
  },
  {
    code: "official_correction",
    title: "Official correction replaces earlier record",
    body: "An Official Correction supersedes the record it corrects. Superseded records remain stored, visible, and sendable for full auditability.",
    badge: "Audit Trail",
    category: "evidence",
  },
  {
    code: "proven_disqualifier",
    title: "A proven disqualifier is enough for INELIGIBLE",
    body: "If an active, authoritative policy and an official record prove a hard disqualifier, the decision is ineligible even if other facts are missing.",
    badge: "Disqualifier",
    category: "decision",
  },
  {
    code: "missing_or_conflict",
    title: "Missing evidence or conflicts → INSUFFICIENT INFORMATION",
    body: "When required evidence is missing or two equal-authority active records conflict, the decision must be insufficient_info unless a separate proven disqualifier exists.",
    badge: "Conservative",
    category: "decision",
  },
  {
    code: "max_evidence",
    title: "Maximum 5 distinct evidence IDs",
    body: "Responses must cite between 1 and 5 distinct document IDs. Every cited ID must match a document submitted in the request payload.",
    badge: "Hard Limit",
    category: "schema",
  },
  {
    code: "minimal_evidence",
    title: "Choose the smallest evidence set",
    body: "Select the minimal set of authoritative documents necessary to prove the decision. Duplicate IDs and unknown IDs invalidate the response.",
    badge: "Scoring",
    category: "schema",
  },
];

function mapRule(rule: {
  id: string;
  code: string;
  title: string;
  body: string;
  badge: string | null;
  category: string | null;
  version: number;
  active: boolean;
  payload: Prisma.JsonValue;
  updatedAt: Date;
}) {
  return {
    id: rule.id,
    code: rule.code,
    title: rule.title,
    body: rule.body,
    badge: rule.badge ?? undefined,
    category: rule.category ?? undefined,
    version: rule.version,
    active: rule.active,
    payload: rule.payload && typeof rule.payload === "object" ? rule.payload : undefined,
    updated_at: rule.updatedAt.toISOString(),
  };
}

export const rulesService = {
  async list(userId: string, activeOnly = false) {
    await this.ensureSeeded(userId);
    const rules = await prisma.verificationRule.findMany({
      where: { userId, ...(activeOnly ? { active: true } : {}) },
      orderBy: { code: "asc" },
    });
    return rules.map(mapRule);
  },

  async ensureSeeded(userId: string) {
    const count = await prisma.verificationRule.count({ where: { userId } });
    if (count > 0) return;
    await prisma.$transaction(
      DEFAULT_RULES.map((rule) =>
        prisma.verificationRule.create({
          data: {
            userId,
            code: rule.code,
            title: rule.title,
            body: rule.body,
            badge: rule.badge ?? null,
            category: rule.category ?? null,
            active: true,
          },
        })
      )
    );
  },

  async create(userId: string, input: RuleInput) {
    const existing = await prisma.verificationRule.findUnique({ where: { userId_code: { userId, code: input.code } } });
    if (existing) throw new ConflictError(`Rule "${input.code}" already exists`);
    const rule = await prisma.verificationRule.create({
      data: {
        userId,
        code: input.code,
        title: input.title,
        body: input.body,
        badge: input.badge ?? null,
        category: input.category ?? null,
        version: input.version ?? 1,
        active: input.active ?? true,
        payload: input.payload ? (JSON.parse(JSON.stringify(input.payload)) as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    });
    return mapRule(rule);
  },

  async update(userId: string, code: string, input: Partial<RuleInput>) {
    const existing = await prisma.verificationRule.findUnique({ where: { userId_code: { userId, code } } });
    if (!existing) throw new NotFoundError(`Rule "${code}" was not found`);
    const rule = await prisma.verificationRule.update({
      where: { id: existing.id },
      data: {
        title: input.title ?? existing.title,
        body: input.body ?? existing.body,
        badge: input.badge ?? existing.badge,
        category: input.category ?? existing.category,
        active: input.active ?? existing.active,
        version: { increment: 1 },
        ...(input.payload ? { payload: JSON.parse(JSON.stringify(input.payload)) as Prisma.InputJsonValue } : {}),
      },
    });
    return mapRule(rule);
  },

  async history(userId: string, code: string) {
    const rule = await prisma.verificationRule.findUnique({ where: { userId_code: { userId, code } } });
    if (!rule) throw new NotFoundError(`Rule "${code}" was not found`);
    return [{ ...mapRule(rule), historical: false }];
  },

  async remove(userId: string, code: string) {
    await prisma.verificationRule.deleteMany({ where: { userId, code } });
    return { deleted: true };
  },
};
