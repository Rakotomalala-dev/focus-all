import { syncPushResponseSchema, taskSchema, type SyncPushResult, type Task } from "@focus/contracts";
import { describe, expect, it, vi } from "vitest";
import { resolveTaskConflict } from "./conflict-resolution";
import { createOfflineStore } from "./offline-store";
import { replayOutbox } from "./outbox-replay";
import { createMemoryStoragePort } from "./storage-port";

// RF-63, chaîne complète : un push hors ligne tombe en conflit, l'utilisateur
// choisit sa version locale, la mutation est rejouée sur la version serveur et
// finit appliquée. Ce test couvre le raccord entre rejeu, conflit et résolution.
const TASK_ID = "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e77";
const MUTATION_ID = "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e78";
const NOW = new Date("2026-11-30T12:00:00.000Z");

function buildTask(overrides: Partial<Task> = {}): Task {
  return taskSchema.parse({
    id: TASK_ID,
    title: "Tâche",
    status: "TODO",
    completedAt: null,
    pinned: false,
    sectionId: null,
    sortOrder: "1",
    version: 5,
    createdAt: "2026-11-25T09:00:00Z",
    updatedAt: "2026-11-25T09:00:00Z",
    ...overrides,
  });
}

function pushResponse(result: Omit<SyncPushResult, "clientMutationId" | "entityId">) {
  return syncPushResponseSchema.parse({
    results: [{ clientMutationId: MUTATION_ID, entityId: TASK_ID, ...result }],
    cursor: 0,
  });
}

describe("conflit hors ligne → choix local → rejeu (RF-63)", () => {
  it("rejoue le choix local sur la version serveur et converge", async () => {
    const store = createOfflineStore(createMemoryStoragePort());
    await store.saveTasks([buildTask({ title: "Version locale" })]);
    await store.enqueueTaskMutation({
      entityId: TASK_ID,
      operation: "UPDATE",
      baseVersion: 5,
      payload: { title: "Version locale" },
      clientMutationId: MUTATION_ID,
      now: NOW,
    });

    const push = vi
      .fn()
      .mockResolvedValueOnce(
        pushResponse({
          status: "conflict",
          version: 6,
          server: buildTask({ title: "Version serveur", version: 6 }),
        }),
      )
      .mockResolvedValueOnce(
        pushResponse({
          status: "applied",
          version: 7,
          server: buildTask({ title: "Version locale", version: 7 }),
        }),
      );

    const conflicted = await replayOutbox({ store, sync: { push } });
    expect(conflicted).toMatchObject({ applied: 0, conflicts: 1, remaining: 0 });

    // Pendant l'arbitrage, le serveur devient la référence visible et les deux
    // versions restent consultables.
    const [conflict] = await store.readConflicts();
    if (conflict === undefined) throw new Error("conflit attendu");
    expect(conflict).toMatchObject({
      taskId: TASK_ID,
      serverTask: { title: "Version serveur", version: 6 },
      localTask: { title: "Version locale" },
    });
    expect(await store.findTask(TASK_ID)).toMatchObject({ title: "Version serveur" });

    const resolution = await resolveTaskConflict(store, conflict.id, "local", NOW);
    expect(resolution.pending).toMatchObject({ entityId: TASK_ID, baseVersion: 6 });

    const replayed = await replayOutbox({ store, sync: { push } });
    expect(replayed).toMatchObject({ applied: 1, conflicts: 0, remaining: 0 });

    expect(await store.readConflicts()).toHaveLength(0);
    expect(await store.readOutbox()).toHaveLength(0);
    expect(await store.findTask(TASK_ID)).toMatchObject({ title: "Version locale", version: 7 });
  });
});
