import { Inject, Injectable } from "@nestjs/common";
import { habitTodayInTimeZone } from "@focus/contracts";
import { PrismaService } from "../../database/prisma.service";
import type {
  DayCount,
  DayLoad,
  DaySeconds,
  DigestRecipient,
  StatsRepository,
  StatsUserContext,
} from "./stats.repository";

// Bornes civiles : `[fromDate 00:00, toDate 23:59:59.999]` dans le fuseau de
// l'utilisateur. Les jours sont ensuite recalculés dans ce même fuseau, jamais
// en UTC, sinon un accomplissement de 23 h tombe la veille.
function startOfDay(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function endOfDay(date: string): Date {
  return new Date(`${date}T23:59:59.999Z`);
}

@Injectable()
export class PrismaStatsRepository implements StatsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findUserContext(userId: string): Promise<StatsUserContext | null> {
    const row = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { timezone: true, weekStartsOn: true, email: true },
    });
    return row === null ? null : row;
  }

  async completedTasksByDay(
    workspaceId: string,
    fromDate: string,
    toDate: string,
    timezone: string,
  ): Promise<readonly DayCount[]> {
    const rows = await this.prisma.task.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        completedAt: { gte: startOfDay(fromDate), lte: endOfDay(toDate) },
      },
      select: { completedAt: true },
    });

    const counts = new Map<string, number>();
    for (const row of rows) {
      if (row.completedAt === null) continue;
      const date = habitTodayInTimeZone(timezone, row.completedAt);
      counts.set(date, (counts.get(date) ?? 0) + 1);
    }
    return [...counts].map(([date, count]) => ({ date, count }));
  }

  async postponedReminders(
    workspaceId: string,
    userId: string,
    fromDate: string,
    toDate: string,
  ): Promise<number> {
    return this.prisma.reminderDelivery.count({
      where: {
        workspaceId,
        userId,
        postponed: true,
        triggerAt: { gte: startOfDay(fromDate), lte: endOfDay(toDate) },
      },
    });
  }

  async trackedSecondsByDay(
    userId: string,
    fromDate: string,
    toDate: string,
    timezone: string,
  ): Promise<readonly DaySeconds[]> {
    const rows = await this.prisma.timeEntry.findMany({
      where: {
        userId,
        startedAt: { gte: startOfDay(fromDate), lte: endOfDay(toDate) },
      },
      select: { startedAt: true, durationSeconds: true },
    });

    const totals = new Map<string, number>();
    for (const row of rows) {
      const date = habitTodayInTimeZone(timezone, row.startedAt);
      totals.set(date, (totals.get(date) ?? 0) + row.durationSeconds);
    }
    return [...totals].map(([date, seconds]) => ({ date, seconds }));
  }

  async listDigestRecipients(): Promise<readonly DigestRecipient[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        notificationPreference: { is: { dailySummaryEnabled: true } },
      },
      select: {
        id: true,
        email: true,
        timezone: true,
        weekStartsOn: true,
        memberships: {
          select: { workspaceId: true },
          orderBy: { joinedAt: "asc" },
          take: 1,
        },
      },
    });

    const recipients: DigestRecipient[] = [];
    for (const row of rows) {
      const membership = row.memberships[0];
      if (membership === undefined) {
        continue;
      }
      recipients.push({
        userId: row.id,
        workspaceId: membership.workspaceId,
        email: row.email,
        timezone: row.timezone,
        weekStartsOn: row.weekStartsOn,
        dailySummaryEnabled: true,
      });
    }
    return recipients;
  }

  // RF-52 : charge du jour = tâches racines encore ouvertes, échéance du jour
  // civil dans le fuseau de l'utilisateur.
  async dueTasksForDay(workspaceId: string, date: string): Promise<DayLoad> {
    const aggregate = await this.prisma.task.aggregate({
      where: {
        workspaceId,
        deletedAt: null,
        parentId: null,
        status: { notIn: ["DONE", "CANCELLED"] },
        dueDate: startOfDay(date),
      },
      _count: { _all: true },
      _sum: { estimateMinutes: true },
    });

    return {
      tasksDue: aggregate._count._all,
      estimateMinutes: aggregate._sum.estimateMinutes ?? 0,
    };
  }
}
