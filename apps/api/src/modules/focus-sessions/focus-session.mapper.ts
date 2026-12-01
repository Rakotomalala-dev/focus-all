import type { FocusSession as FocusSessionRow } from "@prisma/client";
import { focusSessionSchema, type FocusSession } from "@focus/contracts";

export function toFocusSession(row: FocusSessionRow): FocusSession {
  return focusSessionSchema.parse({
    id: row.id,
    userId: row.userId,
    taskId: row.taskId,
    phase: row.phase,
    plannedSeconds: row.plannedSeconds,
    actualSeconds: row.actualSeconds,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt === null ? null : row.endedAt.toISOString(),
    completed: row.completed,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}
