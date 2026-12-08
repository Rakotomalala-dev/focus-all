import type { Habit as HabitRow } from "@prisma/client";
import { habitSchema, type Habit } from "@focus/contracts";

export function toHabit(row: HabitRow): Habit {
  return habitSchema.parse({
    id: row.id,
    userId: row.userId,
    name: row.name,
    icon: row.icon,
    frequency: row.frequency,
    targetCount: row.targetCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

/** `@db.Date` : Prisma renvoie minuit UTC, on ne garde que le jour civil. */
export function toHabitDate(row: { date: Date }): string {
  return row.date.toISOString().slice(0, 10);
}

export function toHabitDateValue(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
