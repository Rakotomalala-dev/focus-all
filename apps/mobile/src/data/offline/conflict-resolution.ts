import {
  taskSchema,
  taskUpdateSchema,
  type Task,
  type TaskUpdate,
} from "@focus/contracts";
import type {
  OfflineStore,
  PendingTaskMutation,
  TaskConflict,
} from "./offline-store";

// RF-63 : un conflit n'est jamais tranché silencieusement. L'utilisateur choisit
// la version serveur, sa version locale, ou une fusion limitée à la description
// (le champ éditorial dont la perte est la plus visible). Le choix local est
// rejoué comme une mutation UPDATE basée sur la version serveur courante, donc
// il reste idempotent et contrôlé par le même verrou optimiste.
export const CONFLICT_RESOLUTIONS = ["server", "local", "merge"] as const;
export type ConflictResolution = (typeof CONFLICT_RESOLUTIONS)[number];

export type ConflictResolutionResult = {
  readonly conflict: TaskConflict;
  readonly resolution: ConflictResolution;
  /** Mutation créée pour propager le choix local ; `null` pour « serveur ». */
  readonly pending: PendingTaskMutation | null;
};

const EDITABLE_KEYS = [
  "title",
  "description",
  "projectId",
  "parentId",
  "dueDate",
  "dueTime",
  "startDate",
  "priority",
  "tagIds",
  "reminders",
  "reminderOffsets",
  "recurrenceRule",
  "recurrenceMode",
  "estimateMinutes",
  "status",
  "pinned",
] as const satisfies readonly (keyof TaskUpdate)[];

function payloadOf(task: Task): TaskUpdate {
  const fields: Record<string, unknown> = {};
  for (const key of EDITABLE_KEYS) {
    if (task[key] !== undefined) fields[key] = task[key];
  }
  return taskUpdateSchema.parse(fields);
}

export function conflictHasMergeableLocal(conflict: TaskConflict): boolean {
  return conflict.operation !== "DELETE" && conflict.localTask !== null;
}

export async function resolveTaskConflict(
  store: OfflineStore,
  conflictId: string,
  resolution: ConflictResolution,
  now: Date = new Date(),
): Promise<ConflictResolutionResult> {
  const conflicts = await store.readConflicts();
  const conflict = conflicts.find((item) => item.id === conflictId);
  if (conflict === undefined) {
    throw new Error("offline.conflict_not_found");
  }

  const server = taskSchema.parse(conflict.serverTask);

  if (resolution === "server") {
    await store.saveTasks([server]);
    await store.removeConflict(conflict.id);
    return { conflict, resolution, pending: null };
  }

  if (resolution === "merge") {
    if (!conflictHasMergeableLocal(conflict) || conflict.localTask === null) {
      throw new Error("offline.conflict_not_mergeable");
    }
    const description = conflict.localTask.description;
    const merged = taskSchema.parse({
      ...server,
      description,
      updatedAt: now.toISOString(),
    });
    await store.saveTasks([merged]);
    const pending = await store.enqueueTaskMutation({
      entityId: conflict.taskId,
      operation: "UPDATE",
      baseVersion: server.version,
      payload: { description },
      now,
    });
    await store.removeConflict(conflict.id);
    return { conflict, resolution, pending };
  }

  if (conflict.operation === "DELETE") {
    await store.removeTasks([conflict.taskId]);
    const pending = await store.enqueueTaskMutation({
      entityId: conflict.taskId,
      operation: "DELETE",
      baseVersion: server.version,
      now,
    });
    await store.removeConflict(conflict.id);
    return { conflict, resolution, pending };
  }

  if (conflict.localTask === null) {
    throw new Error("offline.conflict_local_missing");
  }

  const local = taskSchema.parse({
    ...conflict.localTask,
    version: server.version,
    updatedAt: now.toISOString(),
  });
  await store.saveTasks([local]);
  const pending = await store.enqueueTaskMutation({
    entityId: conflict.taskId,
    operation: "UPDATE",
    baseVersion: server.version,
    payload: payloadOf(conflict.localTask),
    now,
  });
  await store.removeConflict(conflict.id);
  return { conflict, resolution, pending };
}
