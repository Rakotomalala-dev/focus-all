import {
  taskDraftSchema,
  taskListQuerySchema,
  taskSchema,
  taskUpdateSchema,
  type Task,
  type TaskDraftInput,
  type TaskListQuery,
  type TaskStatus,
} from "@focus/contracts";
import { AppError } from "../http/app-error";
import type { OfflineStore } from "../offline/offline-store";
import { selectCachedTasks } from "../offline/local-task-query";
import { uuidV7 } from "../offline/uuid-v7";
import type { TaskPatchInput, TaskRepository } from "./task-repository";

// Repository « miroir » (RF-61) : chaque lecture réseau réussie met à jour la
// copie locale, et une coupure réseau sert la copie au lieu d'une erreur. Les
// mutations confirmées par le serveur mettent aussi le miroir à jour, sans
// jamais bloquer la réponse.
export type CachedTaskRepositoryDeps = {
  readonly now?: () => Date;
  readonly newId?: () => string;
  /** Rejoue l'outbox immédiatement (branché sur le SyncEngine en production). */
  readonly flushOutbox?: () => Promise<void>;
};

export function createCachedTaskRepository(
  remote: TaskRepository,
  store: OfflineStore,
  today: () => string = () => new Date().toISOString().slice(0, 10),
  deps: CachedTaskRepositoryDeps = {},
): TaskRepository {
  const now = deps.now ?? (() => new Date());
  const newId = deps.newId ?? (() => uuidV7());

  function isNetworkError(error: unknown): boolean {
    return error instanceof AppError && error.isNetworkError;
  }

  /**
   * RF-62 : en cas de coupure, la mutation est appliquée au miroir puis
   * inscrite dans l'outbox. Le serveur la recevra au prochain rejeu avec le
   * même `clientMutationId`, donc un retry ne crée pas de doublon.
   */
  async function createOffline(draft: TaskDraftInput): Promise<Task> {
    const parsed = taskDraftSchema.parse(draft);
    const clock = now();
    const timestamp = clock.toISOString();
    const task = taskSchema.parse({
      ...parsed,
      id: newId(),
      sectionId: parsed.sectionId ?? null,
      status: "TODO",
      completedAt: null,
      pinned: false,
      sortOrder: "1",
      version: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await store.saveTasks([task]);
    await store.enqueueTaskMutation({
      entityId: task.id,
      operation: "CREATE",
      payload: parsed,
      now: clock,
    });
    return task;
  }

  async function patchOffline(task: Task, patch: TaskPatchInput): Promise<Task> {
    const parsed = taskUpdateSchema.parse(patch);
    // `undefined` signifie « champ non fourni » : le recopier écraserait la
    // valeur locale par `undefined` et ferait échouer le schéma.
    const fields: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (value !== undefined) fields[key] = value;
    }
    if (Object.keys(fields).length === 0) return task;

    const clock = now();
    const updated = taskSchema.parse({
      ...task,
      ...fields,
      updatedAt: clock.toISOString(),
    });
    await store.saveTasks([updated]);
    await store.enqueueTaskMutation({
      entityId: task.id,
      operation: "UPDATE",
      baseVersion: task.version,
      payload: fields,
      now: clock,
    });
    return updated;
  }

  async function setStatusOffline(task: Task, status: TaskStatus): Promise<Task> {
    const clock = now();
    const timestamp = clock.toISOString();
    const updated = taskSchema.parse({
      ...task,
      status,
      completedAt:
        status === "DONE"
          ? timestamp
          : status === "TODO" || status === "IN_PROGRESS"
            ? null
            : task.completedAt,
      updatedAt: timestamp,
    });
    await store.saveTasks([updated]);
    await store.enqueueTaskMutation({
      entityId: task.id,
      operation: "UPDATE",
      baseVersion: task.version,
      payload: { status },
      now: clock,
    });
    return updated;
  }

  return {
    ...remote,

    list: async (query?: TaskListQuery) => {
      const effective = query ?? taskListQuerySchema.parse({});
      try {
        const page = await remote.list(effective);
        await store.saveTasks(page.items);
        return page;
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        // Sans premier instantané, il n'y a rien à afficher hors ligne : mieux
        // vaut l'erreur réseau que laisser croire que le compte est vide.
        const status = await store.readStatus();
        if (status.lastSyncAt === null) throw error;
        return selectCachedTasks(await store.readTasks(), effective, today());
      }
    },

    findById: async (id: string) => {
      try {
        const task = await remote.findById(id);
        await store.saveTasks([task]);
        return task;
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const cached = await store.findTask(id);
        if (cached === null) throw error;
        return cached;
      }
    },

    create: async (draft) => {
      // RF-62 : la création passe toujours par l'outbox avec un UUID généré
      // côté client. Un POST direct suivi d'un rejeu après réponse perdue
      // créerait un doublon, car le serveur aurait déjà généré son propre id.
      const task = await createOffline(draft);
      if (deps.flushOutbox === undefined) return task;
      try {
        await deps.flushOutbox();
        return (await store.findTask(task.id)) ?? task;
      } catch {
        // La mutation est persistée dans l'outbox : elle sera rejouée à la
        // reconnexion, inutile de faire échouer la création locale.
        return task;
      }
    },

    setStatus: async (task: Task, status) => {
      try {
        const updated = await remote.setStatus(task, status);
        await store.saveTasks([updated]);
        return updated;
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        return setStatusOffline(task, status);
      }
    },

    update: async (task, patch) => {
      try {
        const updated = await remote.update(task, patch);
        await store.saveTasks([updated]);
        return updated;
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        return patchOffline(task, patch);
      }
    },

    remove: async (task) => {
      try {
        await remote.remove(task);
        await store.removeTasks([task.id]);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        await store.removeTasks([task.id]);
        await store.enqueueTaskMutation({
          entityId: task.id,
          operation: "DELETE",
          baseVersion: task.version,
          now: now(),
        });
      }
    },

    restore: async (id) => {
      const restored = await remote.restore(id);
      await store.saveTasks([restored]);
      return restored;
    },

    reorder: async (ids) => {
      const tasks = await remote.reorder(ids);
      await store.saveTasks(tasks);
      return tasks;
    },
  };
}
