import {
  projectSchema,
  tagSchema,
  taskSchema,
  type Project,
  type SyncChange,
  type Tag,
  type Task,
} from "@focus/contracts";
import type {
  OfflineCollection,
  OfflineMetaKey,
  OfflineStoragePort,
  OutboxOperation,
  StoredConflict,
  StoredEntity,
  StoredOutboxEntry,
} from "./storage-port";
import { uuidV7 } from "./uuid-v7";

// Le miroir local alimente la consultation hors ligne (RF-61) : l'instantané
// `/sync/snapshot` remplace les tâches, les listes de projets et de tags les
// complètent, et `meta` porte le curseur et la date de dernière synchronisation.
// Les payloads sont revalidés à la lecture : une ligne corrompue est comptée et
// ignorée au lieu de casser tout l'écran (RF-64).
export type OfflineSnapshotInput = {
  readonly tasks: readonly Task[];
  readonly projects: readonly Project[];
  readonly tags: readonly Tag[];
  readonly cursor: number;
  readonly syncedAt: string;
};

export type OfflineCacheStatus = {
  readonly cursor: number;
  readonly lastSyncAt: string | null;
  readonly taskCount: number;
  readonly projectCount: number;
  readonly tagCount: number;
  readonly corruptedCount: number;
  // RF-62 : mutations locales pas encore confirmées par le serveur.
  readonly outboxCount: number;
  // RF-63 : conflits de version en attente d'un choix explicite.
  readonly conflictCount: number;
};

// Une mutation de tâche en attente. `payload` reste `unknown` : le rejeu le
// valide avec le schéma du contrat correspondant à l'opération.
export type PendingTaskMutation = {
  /** `clientMutationId`, clé d'idempotence du push. */
  readonly id: string;
  readonly entityId: string;
  readonly operation: OutboxOperation;
  readonly baseVersion: number | null;
  readonly payload: unknown;
  readonly createdAt: string;
};

// RF-63 : un conflit confronte la version locale optimiste à la version
// serveur. `localTask` vaut `null` quand l'intention locale était une
// suppression (il n'y a alors rien à fusionner).
export type TaskConflict = {
  /** `clientMutationId` de la mutation refusée, clé de la résolution. */
  readonly id: string;
  readonly taskId: string;
  readonly operation: OutboxOperation;
  readonly localTask: Task | null;
  readonly serverTask: Task;
  readonly createdAt: string;
};

export type RecordTaskConflictInput = {
  readonly id: string;
  readonly taskId: string;
  readonly operation: OutboxOperation;
  readonly localTask: Task | null;
  readonly serverTask: Task;
  readonly now?: Date;
};

export type EnqueueTaskMutationInput = {
  readonly entityId: string;
  readonly operation: OutboxOperation;
  readonly baseVersion?: number;
  readonly payload?: unknown;
  readonly clientMutationId?: string;
  readonly now?: Date;
};

export type OfflineStore = {
  readonly initialize: () => Promise<void>;
  readonly saveSnapshot: (snapshot: OfflineSnapshotInput) => Promise<void>;
  readonly saveTasks: (tasks: readonly Task[]) => Promise<void>;
  readonly removeTasks: (ids: readonly string[]) => Promise<void>;
  // RF-60 : applique un lot de `/sync/pull` au miroir et avance le curseur.
  readonly applySyncChanges: (
    changes: readonly SyncChange[],
    syncedAt: string,
  ) => Promise<number>;
  readonly readTasks: () => Promise<readonly Task[]>;
  readonly findTask: (id: string) => Promise<Task | null>;
  readonly saveProjects: (projects: readonly Project[]) => Promise<void>;
  readonly readProjects: () => Promise<readonly Project[]>;
  readonly saveTags: (tags: readonly Tag[]) => Promise<void>;
  readonly readTags: () => Promise<readonly Tag[]>;
  /** Outbox RF-62, dans l'ordre d'insertion. */
  readonly readOutbox: () => Promise<readonly PendingTaskMutation[]>;
  readonly enqueueTaskMutation: (
    input: EnqueueTaskMutationInput,
  ) => Promise<PendingTaskMutation>;
  /** Après un CREATE appliqué, aligne la version de base des mutations suivantes. */
  readonly updateOutboxBaseVersion: (id: string, baseVersion: number) => Promise<void>;
  readonly removeOutbox: (ids: readonly string[]) => Promise<void>;
  /** RF-63 : conflits persistés, du plus ancien au plus récent. */
  readonly readConflicts: () => Promise<readonly TaskConflict[]>;
  readonly recordConflict: (input: RecordTaskConflictInput) => Promise<void>;
  readonly removeConflict: (id: string) => Promise<void>;
  readonly readStatus: () => Promise<OfflineCacheStatus>;
  readonly reset: () => Promise<void>;
};

type EntitySchema<T> = {
  readonly safeParse: (
    value: unknown,
  ) => { readonly success: true; readonly data: T } | { readonly success: false };
};

function serialize<T extends { readonly id: string }>(
  values: readonly T[],
): readonly StoredEntity[] {
  return values.map((value) => ({ id: value.id, payload: JSON.stringify(value) }));
}

function deserialize<T>(
  entities: readonly StoredEntity[],
  schema: EntitySchema<T>,
): { readonly values: readonly T[]; readonly corrupted: number } {
  const values: T[] = [];
  let corrupted = 0;

  for (const entity of entities) {
    let raw: unknown;
    try {
      raw = JSON.parse(entity.payload);
    } catch {
      corrupted += 1;
      continue;
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      corrupted += 1;
      continue;
    }
    values.push(parsed.data);
  }

  return { values, corrupted };
}

function parseCursor(value: string | null): number {
  if (value === null) return 0;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
}

function parsePayload(value: string | null): unknown {
  if (value === null) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function toConflict(entry: StoredConflict): TaskConflict | null {
  const server = taskSchema.safeParse(JSON.parse(entry.serverPayload));
  if (!server.success) return null;
  if (entry.localPayload === null) {
    return {
      id: entry.id,
      taskId: entry.taskId,
      operation: entry.operation,
      localTask: null,
      serverTask: server.data,
      createdAt: entry.createdAt,
    };
  }
  const local = taskSchema.safeParse(JSON.parse(entry.localPayload));
  return {
    id: entry.id,
    taskId: entry.taskId,
    operation: entry.operation,
    localTask: local.success ? local.data : null,
    serverTask: server.data,
    createdAt: entry.createdAt,
  };
}

function toPending(entry: StoredOutboxEntry): PendingTaskMutation {
  return {
    id: entry.id,
    entityId: entry.entityId,
    operation: entry.operation,
    baseVersion: entry.baseVersion,
    payload: parsePayload(entry.payload),
    createdAt: entry.createdAt,
  };
}

export function createOfflineStore(port: OfflineStoragePort): OfflineStore {
  async function writeMeta(key: OfflineMetaKey, value: string | null): Promise<void> {
    await port.writeMeta(key, value);
  }

  async function readCollection<T>(
    collection: OfflineCollection,
    schema: EntitySchema<T>,
  ): Promise<readonly T[]> {
    const entities = await port.readCollection(collection);
    return deserialize(entities, schema).values;
  }

  return {
    initialize: () => port.initialize(),

    saveSnapshot: async (snapshot) => {
      await port.replaceCollection("tasks", serialize(snapshot.tasks));
      await port.replaceCollection("projects", serialize(snapshot.projects));
      await port.replaceCollection("tags", serialize(snapshot.tags));
      await writeMeta("cursor", String(snapshot.cursor));
      await writeMeta("lastSyncAt", snapshot.syncedAt);
    },

    saveTasks: async (tasks) => {
      await port.upsertEntities("tasks", serialize(tasks));
    },

    removeTasks: async (ids) => {
      await port.deleteEntities("tasks", ids);
    },

    applySyncChanges: async (changes, syncedAt) => {
      const tasks: Task[] = [];
      const removed: string[] = [];
      for (const change of changes) {
        if (change.operation === "DELETE") {
          removed.push(change.entityId);
          continue;
        }
        const parsed = taskSchema.safeParse(change.payload);
        // Un payload illisible est ignoré : le prochain instantané complet
        // répare la copie, tandis que le curseur avance pour ne pas boucler.
        if (parsed.success) {
          tasks.push(parsed.data);
        }
      }
      if (tasks.length > 0) {
        await port.upsertEntities("tasks", serialize(tasks));
      }
      if (removed.length > 0) {
        await port.deleteEntities("tasks", removed);
      }
      const last = changes.at(-1);
      if (last !== undefined) {
        await writeMeta("cursor", String(last.cursor));
        await writeMeta("lastSyncAt", syncedAt);
      }
      return tasks.length + removed.length;
    },

    readTasks: () => readCollection("tasks", taskSchema),

    findTask: async (id) => {
      const tasks = await readCollection("tasks", taskSchema);
      return tasks.find((task) => task.id === id) ?? null;
    },

    saveProjects: async (projects) => {
      await port.upsertEntities("projects", serialize(projects));
    },

    readProjects: () => readCollection("projects", projectSchema),

    saveTags: async (tags) => {
      await port.upsertEntities("tags", serialize(tags));
    },

    readTags: () => readCollection("tags", tagSchema),

    readOutbox: async () => {
      const entries = await port.readOutbox();
      return entries.map(toPending);
    },

    enqueueTaskMutation: async (input) => {
      const now = input.now ?? new Date();
      const entry: StoredOutboxEntry = {
        id: input.clientMutationId ?? uuidV7(now.getTime()),
        entityType: "task",
        entityId: input.entityId,
        operation: input.operation,
        baseVersion: input.baseVersion ?? null,
        payload: input.payload === undefined ? null : JSON.stringify(input.payload),
        createdAt: now.toISOString(),
      };
      await port.putOutbox(entry);
      return toPending(entry);
    },

    updateOutboxBaseVersion: async (id, baseVersion) => {
      const entries = await port.readOutbox();
      const entry = entries.find((item) => item.id === id);
      if (entry === undefined) return;
      await port.putOutbox({ ...entry, baseVersion });
    },

    removeOutbox: async (ids) => {
      await port.deleteOutbox(ids);
    },

    readConflicts: async () => {
      const entries = await port.readConflicts();
      const conflicts: TaskConflict[] = [];
      for (const entry of entries) {
        try {
          const conflict = toConflict(entry);
          if (conflict !== null) conflicts.push(conflict);
        } catch {
          // Une ligne de conflit illisible est ignorée : elle ne doit pas
          // empêcher l'utilisateur de résoudre les autres.
        }
      }
      return conflicts;
    },

    recordConflict: async (input) => {
      const entry: StoredConflict = {
        id: input.id,
        taskId: input.taskId,
        operation: input.operation,
        localPayload:
          input.localTask === null ? null : JSON.stringify(input.localTask),
        serverPayload: JSON.stringify(input.serverTask),
        createdAt: (input.now ?? new Date()).toISOString(),
      };
      await port.putConflict(entry);
    },

    removeConflict: (id) => port.deleteConflict(id),

    readStatus: async () => {
      const [
        taskEntities,
        projectEntities,
        tagEntities,
        cursor,
        lastSyncAt,
        outbox,
        conflicts,
      ] = await Promise.all([
        port.readCollection("tasks"),
        port.readCollection("projects"),
        port.readCollection("tags"),
        port.readMeta("cursor"),
        port.readMeta("lastSyncAt"),
        port.readOutbox(),
        port.readConflicts(),
      ]);
      const tasks = deserialize(taskEntities, taskSchema);
      const projects = deserialize(projectEntities, projectSchema);
      const tags = deserialize(tagEntities, tagSchema);

      return {
        cursor: parseCursor(cursor),
        lastSyncAt,
        taskCount: tasks.values.length,
        projectCount: projects.values.length,
        tagCount: tags.values.length,
        corruptedCount: tasks.corrupted + projects.corrupted + tags.corrupted,
        outboxCount: outbox.length,
        conflictCount: conflicts.length,
      };
    },

    reset: () => port.clear(),
  };
}
