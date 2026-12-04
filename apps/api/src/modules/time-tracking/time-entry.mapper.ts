import type { TimeEntry as TimeEntryRow } from "@prisma/client";
import { timeEntrySchema, type TimeEntry } from "@focus/contracts";

export function toTimeEntry(row: TimeEntryRow): TimeEntry {
  return timeEntrySchema.parse({
    id: row.id,
    userId: row.userId,
    taskId: row.taskId,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt === null ? null : row.endedAt.toISOString(),
    durationSeconds: row.durationSeconds,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}