import { Inject, Injectable } from "@nestjs/common";
import type { Habit } from "@focus/contracts";
import { uuidV7 } from "../../common/uuid-v7";
import { PrismaService } from "../../database/prisma.service";
import { toHabit, toHabitDate, toHabitDateValue } from "./habit.mapper";
import type {
  HabitDraft,
  HabitEntryDate,
  HabitPatch,
  HabitRepository,
  HabitUserContext,
} from "./habit.repository";

@Injectable()
export class PrismaHabitRepository implements HabitRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<readonly Habit[]> {
    const rows = await this.prisma.habit.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map(toHabit);
  }

  async findById(id: string, userId: string): Promise<Habit | null> {
    const row = await this.prisma.habit.findFirst({
      where: { id, userId, deletedAt: null },
    });
    return row === null ? null : toHabit(row);
  }

  async create(draft: HabitDraft): Promise<Habit> {
    const row = await this.prisma.habit.create({
      data: {
        id: uuidV7(),
        userId: draft.userId,
        name: draft.name,
        icon: draft.icon,
        frequency: draft.frequency,
        targetCount: draft.targetCount,
      },
    });
    return toHabit(row);
  }

  async update(
    id: string,
    userId: string,
    patch: HabitPatch,
  ): Promise<Habit | "not_found"> {
    const existing = await this.prisma.habit.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (existing === null) {
      return "not_found";
    }
    const row = await this.prisma.habit.update({
      where: { id },
      data: {
        ...(patch.name === undefined ? {} : { name: patch.name }),
        ...(patch.icon === undefined ? {} : { icon: patch.icon }),
        ...(patch.frequency === undefined ? {} : { frequency: patch.frequency }),
        ...(patch.targetCount === undefined
          ? {}
          : { targetCount: patch.targetCount }),
      },
    });
    return toHabit(row);
  }

  async softDelete(id: string, userId: string): Promise<boolean> {
    const updated = await this.prisma.habit.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return updated.count > 0;
  }

  async listEntries(
    userId: string,
    from: string,
  ): Promise<readonly HabitEntryDate[]> {
    const rows = await this.prisma.habitEntry.findMany({
      where: {
        date: { gte: toHabitDateValue(from) },
        habit: { userId, deletedAt: null },
      },
      select: { habitId: true, date: true },
      orderBy: { date: "asc" },
    });
    return rows.map((row) => ({ habitId: row.habitId, date: toHabitDate(row) }));
  }

  async listEntriesForHabit(
    habitId: string,
    from: string,
  ): Promise<readonly string[]> {
    const rows = await this.prisma.habitEntry.findMany({
      where: { habitId, date: { gte: toHabitDateValue(from) } },
      select: { date: true },
      orderBy: { date: "asc" },
    });
    return rows.map(toHabitDate);
  }

  async upsertEntry(habitId: string, date: string): Promise<void> {
    await this.prisma.habitEntry.upsert({
      where: { habitId_date: { habitId, date: toHabitDateValue(date) } },
      create: { habitId, date: toHabitDateValue(date) },
      update: {},
    });
  }

  async removeEntry(habitId: string, date: string): Promise<void> {
    await this.prisma.habitEntry.deleteMany({
      where: { habitId, date: toHabitDateValue(date) },
    });
  }

  async findUserContext(userId: string): Promise<HabitUserContext | null> {
    const row = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { timezone: true, weekStartsOn: true },
    });
    return row === null
      ? null
      : { timezone: row.timezone, weekStartsOn: row.weekStartsOn };
  }
}
