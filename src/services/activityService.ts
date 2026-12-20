import { prisma } from "../config/prisma";
import { activitySchema } from "../validators/schemas";
import { activityToDto } from "./mappers";
import type { z } from "zod";

type ActivityInput = z.infer<typeof activitySchema>;

export const activityService = {
  async record(userId: string, input: ActivityInput, caseRecordId?: string) {
    const eventId = `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const event = await prisma.activityLog.create({
      data: {
        userId,
        eventId,
        type: input.type,
        title: input.title,
        description: input.description ?? "",
        href: input.href ?? null,
        read: input.read ?? false,
        timestamp: input.timestamp ? new Date(input.timestamp) : new Date(),
        caseRecordId: caseRecordId ?? null,
      },
    });
    // Keep the most recent 100 events, matching the previous client-side cap.
    const older = await prisma.activityLog.findMany({
      where: { userId },
      orderBy: { timestamp: "desc" },
      skip: 100,
      select: { id: true },
    });
    if (older.length) await prisma.activityLog.deleteMany({ where: { id: { in: older.map((o) => o.id) } } });
    return activityToDto(event);
  },

  async list(userId: string, options: { type?: string; unreadOnly?: boolean; limit?: number } = {}) {
    const events = await prisma.activityLog.findMany({
      where: {
        userId,
        ...(options.type ? { type: options.type as never } : {}),
        ...(options.unreadOnly ? { read: false } : {}),
      },
      orderBy: { timestamp: "desc" },
      take: Math.min(options.limit ?? 100, 500),
    });
    return events.map(activityToDto);
  },

  async markAllRead(userId: string) {
    await prisma.activityLog.updateMany({ where: { userId, read: false }, data: { read: true } });
    return this.list(userId);
  },

  async markRead(userId: string, eventId: string) {
    const event = await prisma.activityLog.findFirst({ where: { userId, eventId } });
    if (!event) return null;
    const updated = await prisma.activityLog.update({ where: { id: event.id }, data: { read: true } });
    return activityToDto(updated);
  },

  async remove(userId: string, eventId: string) {
    await prisma.activityLog.deleteMany({ where: { userId, eventId } });
    return { deleted: true };
  },
};
