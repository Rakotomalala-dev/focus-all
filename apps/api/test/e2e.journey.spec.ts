import { randomUUID } from "node:crypto";
import {
  authTokensSchema,
  meResponseSchema,
  projectSchema,
  syncPullResponseSchema,
  syncPushResponseSchema,
  syncSnapshotResponseSchema,
  taskListResponseSchema,
  type AuthTokens,
  type SyncPushResult,
} from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type TestApi } from "./helpers/test-api";

// Parcours E2E HTTP complet (pas un mock) : inscription, workspace personnel,
// projet, création hors ligne, pull incrémental, conflit, résolution et
// cloisonnement. Il vérifie aussi que la propagation observée reste sous 5 s.
const EMAIL = `e2e-${randomUUID()}@focus.local`;
const PASSWORD = "mot-de-passe-e2e-2026";

let api: TestApi;
let tokens: AuthTokens;
let authorization = "";
let projectId = "";
let taskId = "";
let taskCursor = 0;

function request(path: string, options: { method?: string; body?: unknown } = {}) {
  return api.request(path, {
    ...(options.method === undefined ? {} : { method: options.method }),
    ...(options.body === undefined ? {} : { body: options.body }),
    authorization,
  });
}

async function push(mutations: unknown[]): Promise<SyncPushResult[]> {
  const result = await request("/api/v1/sync/push", {
    method: "POST",
    body: { mutations },
  });
  expect(result.status).toBe(200);
  return syncPushResponseSchema.parse(result.body).results;
}

// Attend qu'un changement apparaisse après `since`, comme le polling mobile
// (2 s). Le temps mesuré inclut le push déjà terminé et le prochain pull.
async function waitForChange(since: number, timeoutMs = 5_000): Promise<number> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const result = await request(`/api/v1/sync/pull?since=${since}&limit=100`);
    expect(result.status).toBe(200);
    const page = syncPullResponseSchema.parse(result.body);
    if (page.changes.length > 0) {
      taskCursor = page.nextCursor;
      return Date.now() - started;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Le changement n'a pas été propagé en 5 s.");
}

beforeAll(async () => {
  api = await startTestApi();

  const registered = await api.request("/api/v1/auth/register", {
    method: "POST",
    body: { email: EMAIL, password: PASSWORD, displayName: "E2E Focus" },
  });
  expect(registered.status).toBe(201);
  tokens = authTokensSchema.parse(registered.body);
  authorization = `Bearer ${tokens.accessToken}`;
});

afterAll(async () => {
  await api?.deleteAccount(EMAIL);
  await api?.close();
});

describe("parcours E2E HTTP", () => {
  it("inscrit le compte et ouvre son workspace personnel", async () => {
    const me = await request("/api/v1/me");
    expect(me.status).toBe(200);

    const profile = meResponseSchema.parse(me.body);
    expect(profile.email).toBe(EMAIL);
    expect(profile.workspaces).toHaveLength(1);
    expect(profile.workspaces[0]?.role).toBe("OWNER");
  });

  it("crée un projet visible dans la liste", async () => {
    const created = await request("/api/v1/projects", {
      method: "POST",
      body: { name: "Projet E2E", color: "blue", description: "Parcours complet" },
    });
    expect(created.status).toBe(201);
    const project = projectSchema.parse(created.body);
    projectId = project.id;

    const list = await request("/api/v1/projects");
    expect(list.status).toBe(200);
    expect((list.body as { items: { id: string }[] }).items.map((item) => item.id)).toContain(
      project.id,
    );
  });

  it("crée une tâche hors ligne, la pousse et la retrouve par pull", async () => {
    taskId = randomUUID();
    const [applied] = await push([
      {
        clientMutationId: randomUUID(),
        entityType: "task",
        entityId: taskId,
        operation: "CREATE",
        payload: {
          title: "Tâche E2E",
          projectId,
          priority: "HIGH",
          dueDate: "2026-12-01",
        },
      },
    ]);

    expect(applied).toMatchObject({ status: "applied", entityId: taskId, version: 0 });

    const pull = await request("/api/v1/sync/pull?since=0&limit=100");
    expect(pull.status).toBe(200);
    const page = syncPullResponseSchema.parse(pull.body);
    expect(page.changes.length).toBeGreaterThan(0);
    taskCursor = page.nextCursor;

    const snapshot = syncSnapshotResponseSchema.parse(
      (await request("/api/v1/sync/snapshot")).body,
    );
    expect(snapshot.tasks.find((task) => task.id === taskId)).toMatchObject({
      title: "Tâche E2E",
      projectId,
    });
  });

  it("propage une modification d'un second appareil en moins de 5 s", async () => {
    const [applied] = await push([
      {
        clientMutationId: randomUUID(),
        entityType: "task",
        entityId: taskId,
        operation: "UPDATE",
        baseVersion: 0,
        payload: { title: "Modifiée par B" },
      },
    ]);
    expect(applied).toMatchObject({ status: "applied", version: 1 });

    const elapsed = await waitForChange(taskCursor);
    expect(elapsed).toBeLessThan(5_000);
  });

  it("signale le conflit d'un client en retard sans écraser le serveur", async () => {
    const [conflict] = await push([
      {
        clientMutationId: randomUUID(),
        entityType: "task",
        entityId: taskId,
        operation: "UPDATE",
        baseVersion: 0,
        payload: { title: "Écrasement A" },
      },
    ]);

    expect(conflict).toMatchObject({ status: "conflict", version: 1 });
    expect(conflict?.server).toMatchObject({ title: "Modifiée par B", version: 1 });

    const tasks = taskListResponseSchema.parse((await request("/api/v1/tasks")).body);
    expect(tasks.items.find((task) => task.id === taskId)?.title).toBe("Modifiée par B");
  });

  it("applique le choix local après conflit sur la version serveur", async () => {
    const [resolved] = await push([
      {
        clientMutationId: randomUUID(),
        entityType: "task",
        entityId: taskId,
        operation: "UPDATE",
        baseVersion: 1,
        payload: { title: "Fusion A", description: "Description locale" },
      },
    ]);

    expect(resolved).toMatchObject({ status: "applied", version: 2 });
    expect(resolved?.server).toMatchObject({
      title: "Fusion A",
      description: "Description locale",
    });
  });

  it("cloisonne la tâche : un autre compte ne peut pas la lire", async () => {
    const otherEmail = `e2e-other-${randomUUID()}@focus.local`;
    const registered = await api.request("/api/v1/auth/register", {
      method: "POST",
      body: { email: otherEmail, password: PASSWORD, displayName: "Autre E2E" },
    });
    const other = authTokensSchema.parse(registered.body);

    const result = await api.request(`/api/v1/tasks/${taskId}`, {
      authorization: `Bearer ${other.accessToken}`,
    });
    expect(result.status).toBe(404);

    await api.deleteAccount(otherEmail);
  });
});
