import {
  projectSchema,
  taskBulkResultSchema,
  taskSchema,
  taskListResponseSchema,
  trashResponseSchema,
  type Task,
} from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  startTestApi,
  type HttpResult,
  type RequestOptions,
  type TestApi,
} from "../../../test/helpers/test-api";

// RF-30 : actions groupées. Chaque test repart d'un workspace neuf pour que le
// lot ne dépende pas de l'ordre d'exécution des autres fichiers.
let api: TestApi;
let authorization = "";
let otherAuthorization = "";
let projectId = "";

function request(
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

async function createTasks(titles: readonly string[]): Promise<Task[]> {
  const tasks: Task[] = [];
  for (const title of titles) {
    const created = await request("/api/v1/tasks", { method: "POST", body: { title } });
    expect(created.status).toBe(201);
    tasks.push(taskSchema.parse(created.body));
  }
  return tasks;
}

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("bulk-http"));
  otherAuthorization = await api.bearerToken(await api.createWorkspace("bulk-other"));

  const project = await request("/api/v1/projects", {
    method: "POST",
    body: { name: "Projet bulk" },
  });
  expect(project.status).toBe(201);
  projectId = projectSchema.parse(project.body).id;
});

afterAll(async () => {
  await api?.close();
});

describe("RF-30 — actions groupées", () => {
  it("complète plusieurs tâches en un appel", async () => {
    const tasks = await createTasks(["Lot A", "Lot B", "Lot C"]);

    const result = await request("/api/v1/tasks/bulk", {
      method: "POST",
      body: { action: "COMPLETE", ids: tasks.map((task) => task.id) },
    });

    expect(result.status).toBe(200);
    expect(taskBulkResultSchema.parse(result.body)).toEqual({ updated: 3 });

    const list = await request("/api/v1/tasks?includeCompleted=true");
    const page = taskListResponseSchema.parse(list.body);
    for (const task of tasks) {
      const updated = page.items.find((item) => item.id === task.id);
      expect(updated?.status).toBe("DONE");
      expect(updated?.completedAt).not.toBeNull();
    }
  });

  it("change la priorité d'un lot", async () => {
    const tasks = await createTasks(["Priorité A", "Priorité B"]);

    const result = await request("/api/v1/tasks/bulk", {
      method: "POST",
      body: { action: "PRIORITY", priority: "URGENT", ids: tasks.map((task) => task.id) },
    });
    expect(result.status).toBe(200);

    const list = await request("/api/v1/tasks");
    const page = taskListResponseSchema.parse(list.body);
    for (const task of tasks) {
      expect(page.items.find((item) => item.id === task.id)?.priority).toBe("URGENT");
    }
  });

  it("déplace un lot vers un projet puis vers l'Inbox", async () => {
    const tasks = await createTasks(["Déplacement A", "Déplacement B"]);
    const ids = tasks.map((task) => task.id);

    const moved = await request("/api/v1/tasks/bulk", {
      method: "POST",
      body: { action: "MOVE", projectId, ids },
    });
    expect(moved.status).toBe(200);

    const inProject = await request(`/api/v1/tasks?projectId=${projectId}`);
    const page = taskListResponseSchema.parse(inProject.body);
    for (const id of ids) {
      expect(page.items.some((item) => item.id === id)).toBe(true);
    }

    const backToInbox = await request("/api/v1/tasks/bulk", {
      method: "POST",
      body: { action: "MOVE", projectId: null, ids },
    });
    expect(backToInbox.status).toBe(200);

    const inbox = await request("/api/v1/tasks?inbox=true");
    const inboxPage = taskListResponseSchema.parse(inbox.body);
    for (const id of ids) {
      expect(inboxPage.items.some((item) => item.id === id)).toBe(true);
    }
  });

  it("supprime un lot et le retrouve dans la corbeille", async () => {
    const tasks = await createTasks(["Corbeille A", "Corbeille B"]);

    const result = await request("/api/v1/tasks/bulk", {
      method: "POST",
      body: { action: "DELETE", ids: tasks.map((task) => task.id) },
    });
    expect(result.status).toBe(200);
    expect(taskBulkResultSchema.parse(result.body)).toEqual({ updated: 2 });

    const trash = await request("/api/v1/tasks/trash");
    const page = trashResponseSchema.parse(trash.body);
    for (const task of tasks) {
      expect(page.tasks.some((item) => item.id === task.id)).toBe(true);
    }
  });

  it("refuse un lot vide et une action sans valeur", async () => {
    const empty = await request("/api/v1/tasks/bulk", {
      method: "POST",
      body: { action: "COMPLETE", ids: [] },
    });
    expect(empty.status).toBe(400);

    const missing = await request("/api/v1/tasks/bulk", {
      method: "POST",
      body: { action: "PRIORITY", ids: ["018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e71"] },
    });
    expect(missing.status).toBe(400);
  });

  it("refuse une tâche d'un autre workspace sans appliquer le lot", async () => {
    const tasks = await createTasks(["Isolée"]);

    const foreign = await api.request("/api/v1/tasks/bulk", {
      method: "POST",
      authorization: otherAuthorization,
      body: { action: "COMPLETE", ids: tasks.map((task) => task.id) },
    });
    expect(foreign.status).toBe(404);

    const list = await request("/api/v1/tasks");
    const page = taskListResponseSchema.parse(list.body);
    expect(page.items.find((item) => item.id === tasks[0]?.id)?.status).not.toBe("DONE");
  });
});
