import { importSummarySchema, taskListResponseSchema } from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  startTestApi,
  type HttpResult,
  type RequestOptions,
  type TestApi,
} from "../../../test/helpers/test-api";

// RF-71 : le CSV produit par l'export doit se réimporter tel quel, en une
// requête, sans doublon quand on relance le même fichier.
let api: TestApi;
let authorization = "";

const PROJECT = "018f3b3c-1a2b-7c3d-8e4f-000000000101";
const TAG = "018f3b3c-1a2b-7c3d-8e4f-000000000102";
const TASK = "018f3b3c-1a2b-7c3d-8e4f-000000000103";

const CSV = [
  "type,id,createdAt,updatedAt,name,email,status,priority,dueDate,completedAt,projectId,parentId,description",
  `project,${PROJECT},2026-12-01T00:00:00.000Z,2026-12-01T00:00:00.000Z,Import CSV,,,,,,,`,
  `tag,${TAG},2026-12-01T00:00:00.000Z,,csv-import,,,,,,,`,
  `task,${TASK},2026-12-01T00:00:00.000Z,2026-12-01T00:00:00.000Z,Tâche CSV,,TODO,HIGH,2026-12-20T00:00:00.000Z,,${PROJECT},,"ligne, avec virgule"`,
].join("\r\n");

function request(
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("import-csv"));
});

afterAll(async () => {
  await api?.close();
});

describe("réimport CSV", () => {
  it("crée projet, tag et tâche, puis reste idempotent", async () => {
    const first = await request("/api/v1/me/import", {
      method: "POST",
      body: { format: "csv", content: CSV },
    });
    expect(first.status).toBe(200);
    expect(importSummarySchema.parse(first.body)).toEqual({
      projectsCreated: 1,
      tagsCreated: 1,
      tasksCreated: 1,
      tasksSkipped: 0,
    });

    const tasks = taskListResponseSchema.parse(
      (await request("/api/v1/tasks?limit=100")).body,
    );
    const imported = tasks.items.find((task) => task.id === TASK);
    expect(imported?.title).toBe("Tâche CSV");
    expect(imported?.projectId).toBe(PROJECT);
    expect(imported?.priority).toBe("HIGH");

    const second = await request("/api/v1/me/import", {
      method: "POST",
      body: { format: "csv", content: CSV },
    });
    expect(importSummarySchema.parse(second.body)).toEqual({
      projectsCreated: 0,
      tagsCreated: 0,
      tasksCreated: 0,
      tasksSkipped: 1,
    });
  });

  it("refuse un CSV sans en-tête attendu en 400", async () => {
    const result = await request("/api/v1/me/import", {
      method: "POST",
      body: { format: "csv", content: "id,name\nx,y" },
    });

    expect(result.status).toBe(400);
  });
});
