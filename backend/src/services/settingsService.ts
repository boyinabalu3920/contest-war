import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { NotFoundError } from "../utils/errors";
import { settingsSchema } from "../validators/schemas";
import type { z } from "zod";
import { isN8nConfigured } from "../integrations/n8n";

export type SettingsInput = z.infer<typeof settingsSchema>;

const DEFAULT_SETTINGS: SettingsInput = {
  profile: {
    name: "Placement Coordinator",
    email: "placement.office@university.edu",
    role: "Eligibility Reviewer",
  },
  preferences: { theme: "light", tableDensity: "comfortable", dateFormat: "short" },
};

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export const settingsService = {
  async get(userId: string): Promise<SettingsInput & { integration?: { n8nConfigured?: boolean } }> {
    const settings = await prisma.userSettings.findUnique({ where: { userId } });
    const profile = (settings?.profile ?? DEFAULT_SETTINGS.profile) as SettingsInput["profile"];
    const preferences = (settings?.preferences ?? DEFAULT_SETTINGS.preferences) as SettingsInput["preferences"];
    return {
      profile,
      preferences,
      integration: {
        ...((settings?.integration ?? {}) as Record<string, unknown>),
        n8nConfigured: isN8nConfigured(),
      },
    } as SettingsInput & { integration: { n8nConfigured?: boolean } };
  },

  async save(userId: string, input: SettingsInput) {
    const parsed = settingsSchema.parse(input);
    const saved = await prisma.userSettings.upsert({
      where: { userId },
      create: {
        userId,
        profile: asJson(parsed.profile),
        preferences: asJson(parsed.preferences),
        integration: asJson(parsed.integration ?? {}),
      },
      update: {
        profile: asJson(parsed.profile),
        preferences: asJson(parsed.preferences),
        ...(parsed.integration ? { integration: asJson(parsed.integration) } : {}),
      },
    });
    return { ...parsed, updated_at: saved.updatedAt.toISOString() };
  },

  async exists(userId: string) {
    return Boolean(await prisma.userSettings.findUnique({ where: { userId }, select: { id: true } }));
  },

  async remove(userId: string) {
    const existing = await prisma.userSettings.findUnique({ where: { userId }, select: { id: true } });
    if (!existing) throw new NotFoundError("Settings not found");
    await prisma.userSettings.delete({ where: { userId } });
    return { deleted: true };
  },
};
