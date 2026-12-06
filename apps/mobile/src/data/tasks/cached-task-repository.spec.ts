import {
  taskListQuerySchema,
  taskListResponseSchema,
  taskSchema,
  type Task,
} from "@focus/contracts";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../http/app-error";
import { createOfflineStore } from "../offline/offline-store";
import { createMemoryStoragePort } from "../offline/storage-port";
import { createCachedTaskRepository } from "./cached-task-repository";
import type { TaskRepository } from "./task-repository";

const TODAY = "2026-11-28";
const SYNCED_AT = "2026-11-28T10:00:00.000Z";

function buildTask(id: string, overrides: Partial<Task> = {}): Task {
  return taskSchema.parse({
    id,
    title: "Tâche",
    status: "TODO",
    completedAt: null,
    pinned: false,
    sectionId: null,
    sortOrder: "a0",
    version: 1,
    createdAt: "2026-11-25T09:00:00Z",
    updatedAt: "2026-11-25T09:00:00Z",
    ...overrides,
  });
}

const TODAY_TASK = buildTask("018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e31", {
  title: "Aujourd'hui",
  dueDate: TODAY,
});
const OTHER_TASK = buildTask("018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32", {
  title: "Plus tard",
  dueDate: "2026-12-10",
});

function notConfigured(): Promise<never> {
  return Promise.reject(new Error("méthode non configurée dans ce test"));
}

function remoteStub(overrides: Partial<TaskRepository>): TaskRepository {
  return {
    list: notConfigured,
    findById: notConfigured,
    create: notConfigured,
    setStatus: notConfigured,
    update: notConfigured,
    remove: notConfigured,
    restore: notConfigured,
    reorder: notConfigured,
    bulk: notConfigured,
    emptyInbox: notConfigured,
    trash: notConfigured,
    ...overrides,
  };
}

function networkError(): AppError {
  return new AppError({ isNetworkError: true });
}

describe("cachedTaskRepository", () => {
  it("alimente le miroir à chaque lecture réseau réussie", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const page = taskListResponseSchema.parse({ items: [TODAY_TASK], nextCursor: null });
    const repository = createCachedTaskRepository(
      remoteStub({ list: async () => page }),
      store,
      () => TODAY,
    );

    const result = await repository.list(taskListQuerySchema.parse({}));

    expect(result).toEqual(page);
    expect(await store.readStatus()).toMatchObject({ taskCount: 1 });
  });

  it("sert la copie locale filtrée quand le réseau manque", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveSnapshot({
      tasks: [TODAY_TASK, OTHER_TASK],
      projects: [],
      tags: [],
      cursor: 5,
      syncedAt: SYNCED_AT,
    });
    const repository = createCachedTaskRepository(
      remoteStub({
        list: async () => {
          throw networkError();
        },
      }),
      store,
      () => TODAY,
    );

    const result = await repository.list(
      taskListQuerySchema.parse({ due: "TODAY", limit: 10 }),
    );

    expect(result.nextCursor).toBeNull();
    expect(result.items.map((task) => task.id)).toEqual([TODAY_TASK.id]);
  });

  it("propage l'erreur réseau quand aucun instantané n'a encore été téléchargé", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const repository = createCachedTaskRepository(
      remoteStub({
        list: async () => {
          throw networkError();
        },
      }),
      store,
      () => TODAY,
    );

    await expect(repository.list(taskListQuerySchema.parse({}))).rejects.toBeInstanceOf(
      AppError,
    );
  });

  it("retrouve une tâche dans le miroir hors ligne", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveSnapshot({
      tasks: [TODAY_TASK],
      projects: [],
      tags: [],
      cursor: 1,
      syncedAt: SYNCED_AT,
    });
    const repository = createCachedTaskRepository(
      remoteStub({
        findById: async () => {
          throw networkError();
        },
      }),
      store,
      () => TODAY,
    );

    await expect(repository.findById(TODAY_TASK.id)).resolves.toEqual(TODAY_TASK);
  });

  it("met le miroir à jour après une complétion confirmée", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveTasks([TODAY_TASK]);
    const completed = buildTask(TODAY_TASK.id, { status: "DONE" });
    const repository = createCachedTaskRepository(
      remoteStub({ setStatus: async () => completed }),
      store,
      () => TODAY,
    );

    const result = await repository.setStatus(TODAY_TASK, "DONE");

    expect(result).toEqual(completed);
    expect(await store.findTask(TODAY_TASK.id)).toMatchObject({ status: "DONE" });
  });

  it("retire du miroir une tâche supprimée côté serveur", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveTasks([TODAY_TASK]);
    const repository = createCachedTaskRepository(
      remoteStub({ remove: async () => undefined }),
      store,
      () => TODAY,
    );

    await repository.remove(TODAY_TASK);

    expect(await store.findTask(TODAY_TASK.id)).toBeNull();
  });

  it("ne masque pas une erreur serveur derrière le miroir", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveSnapshot({
      tasks: [TODAY_TASK],
      projects: [],
      tags: [],
      cursor: 1,
      syncedAt: SYNCED_AT,
    });
    const conflict = new AppError({ code: "CONFLICT_VERSION", status: 409 });
    const repository = createCachedTaskRepository(
      remoteStub({
        list: async () => {
          throw conflict;
        },
      }),
      store,
      () => TODAY,
    );

    await expect(repository.list(taskListQuerySchema.parse({}))).rejects.toBe(conflict);
  });

  it("n'écrit jamais dans le miroir depuis une lecture en échec", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveSnapshot({
      tasks: [TODAY_TASK],
      projects: [],
      tags: [],
      cursor: 1,
      syncedAt: SYNCED_AT,
    });
    const read = vi.fn(async () => {
      throw networkError();
    });
    const repository = createCachedTaskRepository(remoteStub({ list: read }), store, () => TODAY);

    await repository.list(taskListQuerySchema.parse({}));

    expect(read).toHaveBeenCalledTimes(1);
    expect(await store.readStatus()).toMatchObject({ taskCount: 1, lastSyncAt: SYNCED_AT });
  });

  it("crée une tâche optimiste et l'inscrit dans l'outbox avant tout réseau", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const repository = createCachedTaskRepository(
      remoteStub({
        create: async () => {
          throw networkError();
        },
      }),
      store,
      () => TODAY,
      {
        now: () => new Date("2026-11-28T12:00:00.000Z"),
        newId: () => "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e61",
      },
    );

    const created = await repository.create({ title: "Acheter du pain" });

    expect(created).toMatchObject({
      id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e61",
      title: "Acheter du pain",
      status: "TODO",
      version: 0,
    });
    expect(await store.findTask(created.id)).toMatchObject({ title: "Acheter du pain" });
    const outbox = await store.readOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      entityId: created.id,
      operation: "CREATE",
      baseVersion: null,
    });
    expect(outbox[0]?.payload).toMatchObject({ title: "Acheter du pain" });
  });

  it("rejoue immédiatement une création quand le flush est branché", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const server = buildTask(TODAY_TASK.id, { title: "Confirmée", version: 1 });
    const flushOutbox = vi.fn(async () => {
      const entry = (await store.readOutbox())[0];
      if (entry === undefined) return;
      await store.removeOutbox([entry.id]);
      await store.saveTasks([server]);
    });
    const repository = createCachedTaskRepository(remoteStub({}), store, () => TODAY, {
      now: () => new Date("2026-11-28T12:00:00.000Z"),
      newId: () => TODAY_TASK.id,
      flushOutbox,
    });

    const created = await repository.create({ title: "Créée" });

    expect(flushOutbox).toHaveBeenCalledTimes(1);
    expect(created).toMatchObject({ title: "Confirmée", version: 1 });
    expect(await store.readOutbox()).toHaveLength(0);
  });

  it("applique une modification au miroir et la met en attente (RF-62)", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const task = buildTask(TODAY_TASK.id, { version: 3 });
    await store.saveTasks([task]);
    const repository = createCachedTaskRepository(
      remoteStub({
        update: async () => {
          throw networkError();
        },
      }),
      store,
      () => TODAY,
      { now: () => new Date("2026-11-28T12:00:00.000Z") },
    );

    const updated = await repository.update(task, { title: "Titre hors ligne" });

    expect(updated).toMatchObject({ title: "Titre hors ligne", version: 3 });
    expect(await store.findTask(task.id)).toMatchObject({ title: "Titre hors ligne" });
    const outbox = await store.readOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ operation: "UPDATE", baseVersion: 3 });
    expect(outbox[0]?.payload).toEqual({ title: "Titre hors ligne" });
  });

  it("termine une tâche hors ligne avec sa date de complétion locale", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const task = buildTask(TODAY_TASK.id, { version: 2 });
    await store.saveTasks([task]);
    const repository = createCachedTaskRepository(
      remoteStub({
        setStatus: async () => {
          throw networkError();
        },
      }),
      store,
      () => TODAY,
      { now: () => new Date("2026-11-28T12:00:00.000Z") },
    );

    const updated = await repository.setStatus(task, "DONE");

    expect(updated).toMatchObject({
      status: "DONE",
      completedAt: "2026-11-28T12:00:00.000Z",
      version: 2,
    });
    expect((await store.readOutbox())[0]?.payload).toEqual({ status: "DONE" });
  });

  it("retire la tâche du miroir et met la suppression en attente", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const task = buildTask(TODAY_TASK.id, { version: 4 });
    await store.saveTasks([task]);
    const repository = createCachedTaskRepository(
      remoteStub({
        remove: async () => {
          throw networkError();
        },
      }),
      store,
      () => TODAY,
    );

    await repository.remove(task);

    expect(await store.findTask(task.id)).toBeNull();
    expect((await store.readOutbox())[0]).toMatchObject({
      entityId: task.id,
      operation: "DELETE",
      baseVersion: 4,
    });
  });

  it("ne met pas en attente une erreur serveur déterministe sur une mise à jour", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const task = buildTask(TODAY_TASK.id);
    const conflict = new AppError({ code: "CONFLICT_VERSION", status: 409 });
    const repository = createCachedTaskRepository(
      remoteStub({
        update: async () => {
          throw conflict;
        },
      }),
      store,
      () => TODAY,
    );

    await expect(repository.update(task, { title: "Conflit" })).rejects.toBe(conflict);
    expect(await store.readOutbox()).toHaveLength(0);
  });
});
