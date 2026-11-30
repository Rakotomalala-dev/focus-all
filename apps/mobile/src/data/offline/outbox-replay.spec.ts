import { syncPushResponseSchema, taskSchema, type Task } from "@focus/contracts";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../http/app-error";
import { createOfflineStore } from "./offline-store";
import { replayOutbox } from "./outbox-replay";
import { createMemoryStoragePort } from "./storage-port";

const TASK_ID = "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e01";
const CREATED_ID = "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e02";

function buildTask(overrides: Partial<Task> = {}): Task {
  return taskSchema.parse({
    id: TASK_ID,
    title: "Tâche",
    status: "TODO",
    completedAt: null,
    pinned: false,
    sortOrder: "1",
    version: 5,
    createdAt: "2026-11-25T09:00:00Z",
    updatedAt: "2026-11-25T09:00:00Z",
    ...overrides,
  });
}

function pushResponse(result: {
  readonly clientMutationId: string;
  readonly status: "applied" | "conflict" | "rejected";
  readonly entityId: string;
  readonly version?: number;
  readonly server?: Task | null;
  readonly code?: string;
  readonly reason?: string;
}) {
  return syncPushResponseSchema.parse({
    results: [result],
    cursor: 10,
  });
}

describe("replayOutbox", () => {
  it("applique une mise à jour, remplace la ligne locale et vide l'outbox", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveTasks([buildTask()]);
    const entry = await store.enqueueTaskMutation({
      entityId: TASK_ID,
      operation: "UPDATE",
      baseVersion: 5,
      payload: { status: "DONE" },
      clientMutationId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e11",
      now: new Date("2026-11-30T10:00:00.000Z"),
    });
    const server = buildTask({ status: "DONE", version: 6 });
    const push = vi.fn(async () =>
      pushResponse({
        clientMutationId: entry.id,
        status: "applied",
        entityId: TASK_ID,
        version: 6,
        server,
      }),
    );

    const outcome = await replayOutbox({ store, sync: { push } });

    expect(outcome).toEqual({
      attempted: 1,
      applied: 1,
      conflicts: 0,
      rejected: 0,
      remaining: 0,
      error: null,
    });
    expect(await store.findTask(TASK_ID)).toMatchObject({ status: "DONE", version: 6 });
    expect(await store.readOutbox()).toHaveLength(0);
    expect(push).toHaveBeenCalledWith([
      expect.objectContaining({
        clientMutationId: entry.id,
        entityType: "task",
        entityId: TASK_ID,
        operation: "UPDATE",
        baseVersion: 5,
        payload: { status: "DONE" },
      }),
    ]);
  });

  it("aligne la version de base d'une mise à jour qui suit une création", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const created = await store.enqueueTaskMutation({
      entityId: CREATED_ID,
      operation: "CREATE",
      payload: { title: "Créée hors ligne", priority: "NONE", tagIds: [], reminders: [], reminderOffsets: [] },
      clientMutationId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e12",
      now: new Date("2026-11-30T10:00:00.000Z"),
    });
    const updated = await store.enqueueTaskMutation({
      entityId: CREATED_ID,
      operation: "UPDATE",
      baseVersion: 0,
      payload: { status: "DONE" },
      clientMutationId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e13",
      now: new Date("2026-11-30T10:00:01.000Z"),
    });

    const serverAfterCreate = buildTask({ id: CREATED_ID, version: 1 });
    const push = vi
      .fn()
      .mockResolvedValueOnce(
        pushResponse({
          clientMutationId: created.id,
          status: "applied",
          entityId: CREATED_ID,
          version: 1,
          server: serverAfterCreate,
        }),
      )
      .mockResolvedValueOnce(
        pushResponse({
          clientMutationId: updated.id,
          status: "applied",
          entityId: CREATED_ID,
          version: 2,
          server: buildTask({ id: CREATED_ID, status: "DONE", version: 2 }),
        }),
      );

    const outcome = await replayOutbox({ store, sync: { push } });

    expect(outcome.applied).toBe(2);
    expect(push).toHaveBeenNthCalledWith(1, [
      expect.objectContaining({ operation: "CREATE" }),
    ]);
    expect(push).toHaveBeenNthCalledWith(2, [
      expect.objectContaining({ operation: "UPDATE", baseVersion: 1 }),
    ]);
    expect(await store.readStatus()).toMatchObject({ outboxCount: 0 });
  });

  it("conserve le conflit pour choix explicite et affiche la version serveur", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveTasks([buildTask({ title: "Locale", version: 5 })]);
    const entry = await store.enqueueTaskMutation({
      entityId: TASK_ID,
      operation: "UPDATE",
      baseVersion: 5,
      payload: { title: "Locale" },
      clientMutationId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e14",
    });
    const server = buildTask({ title: "Serveur", version: 9 });
    const push = vi.fn(async () =>
      pushResponse({
        clientMutationId: entry.id,
        status: "conflict",
        entityId: TASK_ID,
        version: 9,
        server,
      }),
    );

    const outcome = await replayOutbox({ store, sync: { push } });

    expect(outcome).toMatchObject({ conflicts: 1, applied: 0, remaining: 0 });
    expect(await store.findTask(TASK_ID)).toMatchObject({ title: "Serveur", version: 9 });
    expect(await store.readConflicts()).toEqual([
      expect.objectContaining({
        id: entry.id,
        taskId: TASK_ID,
        operation: "UPDATE",
        localTask: expect.objectContaining({ title: "Locale" }),
        serverTask: expect.objectContaining({ title: "Serveur", version: 9 }),
      }),
    ]);
    expect(await store.readStatus()).toMatchObject({ conflictCount: 1 });
  });

  it("retire une mutation rejetée sans bloquer les suivantes", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    const entry = await store.enqueueTaskMutation({
      entityId: TASK_ID,
      operation: "DELETE",
      baseVersion: 5,
      clientMutationId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e15",
    });
    const push = vi.fn(async () =>
      pushResponse({
        clientMutationId: entry.id,
        status: "rejected",
        entityId: TASK_ID,
        code: "NOT_FOUND",
        reason: "task.not_found",
      }),
    );

    const outcome = await replayOutbox({ store, sync: { push } });

    expect(outcome).toMatchObject({ rejected: 1, remaining: 0 });
    expect(await store.readOutbox()).toHaveLength(0);
  });

  it("resynchronise après un rejet pour retirer la tâche fantôme du miroir", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    // Tâche optimiste restée dans le miroir après une création locale.
    await store.saveTasks([buildTask({ id: TASK_ID, title: "Fantôme", version: 0 })]);
    const entry = await store.enqueueTaskMutation({
      entityId: TASK_ID,
      operation: "CREATE",
      payload: { title: "Fantôme" },
      clientMutationId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e17",
    });
    const push = vi.fn(async () =>
      pushResponse({
        clientMutationId: entry.id,
        status: "rejected",
        entityId: TASK_ID,
        code: "VALIDATION_FAILED",
        reason: "sync.invalid_payload",
      }),
    );
    const resync = vi.fn(async () => {
      await store.saveSnapshot({
        tasks: [],
        projects: [],
        tags: [],
        cursor: 11,
        syncedAt: "2026-11-30T10:00:00.000Z",
      });
    });

    const outcome = await replayOutbox({ store, sync: { push }, resync });

    expect(outcome).toMatchObject({ rejected: 1, remaining: 0, error: null });
    expect(resync).toHaveBeenCalledTimes(1);
    expect(await store.findTask(TASK_ID)).toBeNull();
  });

  it("ne resynchronise pas quand le réseau manque", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.enqueueTaskMutation({
      entityId: TASK_ID,
      operation: "DELETE",
      baseVersion: 5,
      clientMutationId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e18",
    });
    const push = vi.fn(async () => {
      throw new AppError({ isNetworkError: true });
    });
    const resync = vi.fn(async () => undefined);

    const outcome = await replayOutbox({ store, sync: { push }, resync });

    expect(outcome.remaining).toBe(1);
    expect(resync).not.toHaveBeenCalled();
  });

  it("conserve l'outbox quand le réseau manque", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.enqueueTaskMutation({
      entityId: TASK_ID,
      operation: "DELETE",
      baseVersion: 5,
      clientMutationId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e16",
    });
    const push = vi.fn(async () => {
      throw new AppError({ isNetworkError: true });
    });

    const outcome = await replayOutbox({ store, sync: { push } });

    expect(outcome).toMatchObject({ remaining: 1, applied: 0 });
    expect(outcome.error).toBeInstanceOf(AppError);
    expect(await store.readOutbox()).toHaveLength(1);
  });
});
