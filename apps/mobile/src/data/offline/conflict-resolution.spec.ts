import { taskSchema, type Task } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import {
  conflictHasMergeableLocal,
  resolveTaskConflict,
} from "./conflict-resolution";
import { createOfflineStore } from "./offline-store";
import { createMemoryStoragePort } from "./storage-port";

const TASK_ID = "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e31";
const NOW = new Date("2026-11-30T12:00:00.000Z");

function buildTask(overrides: Partial<Task> = {}): Task {
  return taskSchema.parse({
    id: TASK_ID,
    title: "Tâche",
    description: "Description serveur",
    status: "TODO",
    completedAt: null,
    pinned: false,
    sectionId: null,
    sortOrder: "1",
    version: 9,
    createdAt: "2026-11-25T09:00:00Z",
    updatedAt: "2026-11-25T09:00:00Z",
    ...overrides,
  });
}

async function seedConflict(
  operation: "CREATE" | "UPDATE" | "DELETE" = "UPDATE",
  localTask: Task | null = buildTask({
    title: "Version locale",
    description: "Description locale",
    version: 5,
  }),
) {
  const store = createOfflineStore(createMemoryStoragePort());
  const serverTask = buildTask();
  await store.recordConflict({
    id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32",
    taskId: TASK_ID,
    operation,
    localTask,
    serverTask,
    now: NOW,
  });
  return { store, serverTask };
}

describe("resolveTaskConflict", () => {
  it("choisit la version serveur et retire le conflit", async () => {
    const { store, serverTask } = await seedConflict();

    const result = await resolveTaskConflict(store, "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32", "server");

    expect(result.pending).toBeNull();
    expect(await store.readConflicts()).toHaveLength(0);
    expect(await store.findTask(TASK_ID)).toMatchObject({
      title: serverTask.title,
      version: 9,
    });
    expect(await store.readOutbox()).toHaveLength(0);
  });

  it("rejoue la version locale sur la version serveur", async () => {
    const { store } = await seedConflict();

    const result = await resolveTaskConflict(store, "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32", "local");

    expect(result.pending).toMatchObject({
      entityId: TASK_ID,
      operation: "UPDATE",
      baseVersion: 9,
      payload: expect.objectContaining({
        title: "Version locale",
        description: "Description locale",
      }),
    });
    expect(await store.findTask(TASK_ID)).toMatchObject({
      title: "Version locale",
      version: 9,
    });
    expect(await store.readStatus()).toMatchObject({
      conflictCount: 0,
      outboxCount: 1,
    });
  });

  it("fusionne uniquement la description locale dans la version serveur", async () => {
    const { store } = await seedConflict();

    const result = await resolveTaskConflict(store, "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32", "merge");

    expect(result.pending?.payload).toEqual({ description: "Description locale" });
    expect(await store.findTask(TASK_ID)).toMatchObject({
      title: "Tâche",
      description: "Description locale",
      version: 9,
    });
    expect(await store.readConflicts()).toHaveLength(0);
  });

  it("conserve une suppression locale comme choix explicite", async () => {
    const { store } = await seedConflict("DELETE", null);

    const result = await resolveTaskConflict(store, "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32", "local");

    expect(result.pending).toMatchObject({
      operation: "DELETE",
      baseVersion: 9,
    });
    expect(await store.findTask(TASK_ID)).toBeNull();
    expect(await store.readOutbox()).toHaveLength(1);
  });

  it("refuse la fusion quand l'intention locale est une suppression", async () => {
    const { store } = await seedConflict("DELETE", null);
    const [conflict] = await store.readConflicts();

    expect(conflict === undefined ? false : conflictHasMergeableLocal(conflict)).toBe(false);
    await expect(
      resolveTaskConflict(store, "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32", "merge"),
    ).rejects.toThrow("offline.conflict_not_mergeable");
  });

  it("refuse un conflit déjà résolu", async () => {
    const { store } = await seedConflict();
    await store.removeConflict("018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32");

    await expect(
      resolveTaskConflict(store, "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e32", "server"),
    ).rejects.toThrow("offline.conflict_not_found");
  });
});
