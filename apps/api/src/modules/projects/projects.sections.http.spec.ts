import {
  projectSchema,
  projectSectionListResponseSchema,
  projectSectionSchema,
  taskSchema,
} from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type HttpResult, type RequestOptions, type TestApi } from "../../../test/helpers/test-api";

// RF-13 : sections de projet. Même harnais que les autres spec HTTP — vraie
// application Nest + Fastify, vrai repository Prisma, jeton signé.
let api: TestApi;
let authorization = "";
let otherAuthorization = "";
let projectId = "";
let otherProjectId = "";

function request(
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("sections-http"));
  otherAuthorization = await api.bearerToken(await api.createWorkspace("sections-other"));

  const created = await request("/api/v1/projects", {
    method: "POST",
    body: { name: "Projet sections" },
  });
  expect(created.status).toBe(201);
  projectId = projectSchema.parse(created.body).id;

  const other = await api.request("/api/v1/projects", {
    method: "POST",
    authorization: otherAuthorization,
    body: { name: "Projet sections" },
  });
  expect(other.status).toBe(201);
  otherProjectId = projectSchema.parse(other.body).id;
});

afterAll(async () => {
  await api?.close();
});

describe("RF-13 — sections de projet", () => {
  it("crée des sections ordonnées et les liste", async () => {
    const first = await request(`/api/v1/projects/${projectId}/sections`, {
      method: "POST",
      body: { name: "  À faire  " },
    });
    expect(first.status).toBe(201);
    const section = projectSectionSchema.parse(first.body);
    expect(section.name).toBe("À faire");
    expect(section.projectId).toBe(projectId);

    const second = await request(`/api/v1/projects/${projectId}/sections`, {
      method: "POST",
      body: { name: "En attente client" },
    });
    expect(second.status).toBe(201);

    const list = await request(`/api/v1/projects/${projectId}/sections`);
    expect(list.status).toBe(200);
    const page = projectSectionListResponseSchema.parse(list.body);
    expect(page.items.map((item) => item.name)).toEqual(["À faire", "En attente client"]);
    expect(Number(page.items[0]?.sortOrder)).toBeLessThan(Number(page.items[1]?.sortOrder));
  });

  it("refuse un nom vide", async () => {
    const result = await request(`/api/v1/projects/${projectId}/sections`, {
      method: "POST",
      body: { name: "   " },
    });
    expect(result.status).toBe(400);
  });

  it("renomme une section", async () => {
    const list = await request(`/api/v1/projects/${projectId}/sections`);
    const section = projectSectionListResponseSchema.parse(list.body).items[0];
    expect(section).toBeDefined();

    const renamed = await request(`/api/v1/projects/${projectId}/sections/${section?.id}`, {
      method: "PATCH",
      body: { name: "À démarrer" },
    });
    expect(renamed.status).toBe(200);
    expect(projectSectionSchema.parse(renamed.body).name).toBe("À démarrer");
  });

  it("rattache une tâche à une section de son projet et refuse celles d'un autre projet", async () => {
    const list = await request(`/api/v1/projects/${projectId}/sections`);
    const section = projectSectionListResponseSchema.parse(list.body).items[0];
    expect(section).toBeDefined();

    const created = await request("/api/v1/tasks", {
      method: "POST",
      body: { title: "Tâche sectionnée", projectId, sectionId: section?.id },
    });
    expect(created.status).toBe(201);
    expect(taskSchema.parse(created.body).sectionId).toBe(section?.id);

    // Une section d'un autre projet n'est jamais acceptée.
    const foreignSection = await api.request(`/api/v1/projects/${otherProjectId}/sections`, {
      method: "POST",
      authorization: otherAuthorization,
      body: { name: "Section étrangère" },
    });
    expect(foreignSection.status).toBe(201);
    const foreignSectionId = projectSectionSchema.parse(foreignSection.body).id;

    const rejected = await request("/api/v1/tasks", {
      method: "POST",
      body: { title: "Tâche invalide", projectId, sectionId: foreignSectionId },
    });
    expect(rejected.status).toBe(400);

    // Déplacer la tâche vers l'Inbox détache la section.
    const task = taskSchema.parse(created.body);
    const moved = await request(`/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      body: { projectId: null, version: task.version },
    });
    expect(moved.status).toBe(200);
    expect(taskSchema.parse(moved.body).sectionId).toBeNull();
  });

  it("supprime la section sans supprimer les tâches qu'elle contenait", async () => {
    const list = await request(`/api/v1/projects/${projectId}/sections`);
    const section = projectSectionListResponseSchema.parse(list.body).items[0];
    expect(section).toBeDefined();

    const created = await request("/api/v1/tasks", {
      method: "POST",
      body: { title: "Tâche orpheline", projectId, sectionId: section?.id },
    });
    const task = taskSchema.parse(created.body);

    const removed = await request(`/api/v1/projects/${projectId}/sections/${section?.id}`, {
      method: "DELETE",
    });
    expect(removed.status).toBe(204);

    const fetched = await request(`/api/v1/tasks/${task.id}`);
    expect(fetched.status).toBe(200);
    expect(taskSchema.parse(fetched.body).sectionId).toBeNull();
  });

  it("isole les sections entre workspaces", async () => {
    const list = await request(`/api/v1/projects/${projectId}/sections`);
    const section = projectSectionListResponseSchema.parse(list.body).items[0];
    expect(section).toBeDefined();

    const foreignList = await api.request(`/api/v1/projects/${projectId}/sections`, {
      authorization: otherAuthorization,
    });
    expect(foreignList.status).toBe(404);

    const foreignRename = await api.request(
      `/api/v1/projects/${projectId}/sections/${section?.id}`,
      { method: "PATCH", authorization: otherAuthorization, body: { name: "Piraté" } },
    );
    expect(foreignRename.status).toBe(404);
  });
});
