import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { NotificationItem } from "@focus/contracts";
import { PrismaService } from "../../database/prisma.service";
import type { NewNotification, NotificationPage, NotificationRepository } from "./notification.repository";

type Row = {
  readonly id: string;
  readonly kind: NotificationItem["kind"];
  readonly title: string;
  readonly body: string;
  readonly taskId: string | null;
  readonly readAt: Date | null;
  readonly createdAt: Date;
};

function toItem(row: Row): NotificationItem {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    taskId: row.taskId,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

const SELECT = {
  id: true,
  kind: true,
  title: true,
  body: true,
  taskId: true,
  readAt: true,
  createdAt: true,
} as const;

@Injectable()
export class PrismaNotificationRepository implements NotificationRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async record(input: NewNotification): Promise<void> {
    await this.prisma.notification.create({ data: input });
  }

  async list(
    userId: string,
    query: { readonly cursor?: string; readonly unreadOnly: boolean; readonly limit: number },
  ): Promise<NotificationPage> {
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.unreadOnly ? { readAt: null } : {}),
      // Les ids sont des UUID v7, donc triables par temps : le curseur reste un
      // id et évite un décalage quand une notification arrive entre deux pages.
      ...(query.cursor === undefined ? {} : { id: { lt: query.cursor } }),
    };

    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: query.limit + 1,
        select: SELECT,
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    const page = rows.slice(0, query.limit);
    return {
      rows: page.map(toItem),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
      unreadCount,
    };
  }

  async markRead(userId: string, id: string): Promise<boolean> {
    const updated = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (updated.count > 0) {
      return true;
    }
    // Déjà lue : l'opération reste idempotente et ne révèle pas l'état.
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    return existing !== null;
  }

  async markAllRead(userId: string): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return result.count;
  }
}
