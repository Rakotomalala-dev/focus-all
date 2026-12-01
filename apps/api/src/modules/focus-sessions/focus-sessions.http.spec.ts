import {
  focusSessionSchema,
  focusSessionListResponseSchema,
  taskSchema,
} from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  startTestApi,
  type HttpResult,
  type RequestOptions,
  type TestApi,
} from "../../../test/helpers/test-api";

let api: TestApi;
let authorization = "";

function request(
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("focus-sessions-http"));
});

afterAll(async () => {
  await api?.close();
});

describe("RF-40 — concentration (Pomodoro)", () => {
  it("démarre une session de concentration liée à une tâche", async () => {
    const task = taskSchema.parse(
      (await request("/api/v1/tasks", { method: "POST", body: { title: "Tâche focus" } })).body,
    );

    const result = await request("/api/v1/focus-sessions", {
      method: "POST",
      body: { taskId: task.id, phase: "FOCUS", plannedSeconds: 1500 },
    });
    expect(result.status).toBe(201);
    const session = focusSessionSchema.parse(result.body);
    expect(session.taskId).toBe(task.id);
    expect(session.phase).toBe("FOCUS");
    expect(session.plannedSeconds).toBe(1500);
    expect(session.actualSeconds).toBe(0);
    expect(session.completed).toBe(false);
    expect(session.startedAt).toBeTruthy();
    expect(session.endedAt).toBeNull();
  });

  it("démarre une session sans tâche", async () => {
    const result = await request("/api/v1/focus-sessions", {
      method: "POST",
      body: { phase: "FOCUS", plannedSeconds: 300 },
    });
    expect(result.status).toBe(201);
    const session = focusSessionSchema.parse(result.body);
    expect(session.taskId).toBeNull();
  });

  it("valide la durée planifiée (positive, bornée)", async () => {
    const zero = await request("/api/v1/focus-sessions", {
      method: "POST",
      body: { phase: "FOCUS", plannedSeconds: 0 },
    });
    expect(zero.status).toBe(400);

    const huge = await request("/api/v1/focus-sessions", {
      method: "POST",
      body: { phase: "FOCUS", plannedSeconds: 86401 },
    });
    expect(huge.status).toBe(400);
  });

  it("met à jour une session (actualSeconds, completed, endedAt)", async () => {
    const created = focusSessionSchema.parse(
      (await request("/api/v1/focus-sessions", {
        method: "POST",
        body: { phase: "FOCUS", plannedSeconds: 1500 },
      })).body,
    );

    const updated = await request(`/api/v1/focus-sessions/${created.id}`, {
      method: "PATCH",
      body: { actualSeconds: 1200, completed: true, endedAt: new Date().toISOString() },
    });
    expect(updated.status).toBe(200);
    const session = focusSessionSchema.parse(updated.body);
    expect(session.actualSeconds).toBe(1200);
    expect(session.completed).toBe(true);
    expect(session.endedAt).toBeTruthy();
  });

  it("liste les sessions de l'utilisateur", async () => {
    const list = focusSessionListResponseSchema.parse(
      (await request("/api/v1/focus-sessions")).body,
    );
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.nextCursor).toBeNull();
  });

  it("filtre par tâche", async () => {
    const task = taskSchema.parse(
      (await request("/api/v1/tasks", { method: "POST", body: { title: "Tâche filter" } })).body,
    );
    await request("/api/v1/focus-sessions", {
      method: "POST",
      body: { taskId: task.id, phase: "FOCUS", plannedSeconds: 600 },
    });

    const filtered = focusSessionListResponseSchema.parse(
      (await request(`/api/v1/focus-sessions?taskId=${task.id}`)).body,
    );
    expect(filtered.items.every((s) => s.taskId === task.id)).toBe(true);
  });

  it("refuse une session liée à une tâche inexistante", async () => {
    const result = await request("/api/v1/focus-sessions", {
      method: "POST",
      body: { taskId: "018f3b3c-1a2b-7c3d-8e4f-ffffffffffff", phase: "FOCUS", plannedSeconds: 600 },
    });
    expect(result.status).toBe(404);
  });

  it("supprime une session", async () => {
    const created = focusSessionSchema.parse(
      (await request("/api/v1/focus-sessions", {
        method: "POST",
        body: { phase: "FOCUS", plannedSeconds: 600 },
      })).body,
    );

    const removed = await request(`/api/v1/focus-sessions/${created.id}`, {
      method: "DELETE",
    });
    expect(removed.status).toBe(204);

    const notFound = await request(`/api/v1/focus-sessions/${created.id}`);
    expect(notFound.status).toBe(404);
  });

  it("isole les sessions entre workspaces", async () => {
    const otherWorkspace = await api.createWorkspace("focus-other");
    const otherAuth = await api.bearerToken(otherWorkspace);

    const created = focusSessionSchema.parse(
      (await request("/api/v1/focus-sessions", {
        method: "POST",
        body: { phase: "FOCUS", plannedSeconds: 600 },
      })).body,
    );

    const foreignRead = await api.request(`/api/v1/focus-sessions/${created.id}`, {
      authorization: otherAuth,
    });
    expect(foreignRead.status).toBe(404);

    const foreignDelete = await api.request(`/api/v1/focus-sessions/${created.id}`, {
      method: "DELETE",
      authorization: otherAuth,
    });
    expect(foreignDelete.status).toBe(404);

    // Session was already deleted by the first user, so 404 is expected
    const stillThere = await request(`/api/v1/focus-sessions/${created.id}`);
    expect(stillThere.status).toBe(404);
  });
});
