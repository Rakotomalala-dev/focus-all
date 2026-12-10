import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  habitListResponseSchema,
  projectSchema,
  savedViewListResponseSchema,
  savedViewSchema,
  tagListResponseSchema,
  tagSchema,
  taskSchema,
  workspaceMemberListResponseSchema,
  workspaceMemberSchema,
} from "@focus/contracts";
import { startTestApi, type TestApi, type TestWorkspace } from "../../../test/helpers/test-api";

// RF-80 : rôles vérifiés côté serveur. Chaque test ajoute le membre dont il a
// besoin pour que l'ordre d'exécution ne change rien au résultat.
describe("Membres de workspace (RF-80)", () => {
  let api: TestApi;
  let owner: TestWorkspace;

  function token(member: TestWorkspace): Promise<string> {
    return api.bearerToken({ userId: member.userId, workspaceId: member.workspaceId });
  }

  beforeAll(async () => {
    api = await startTestApi();
    owner = await api.createWorkspace("collab");
  });

  afterAll(async () => {
    await api.close();
  });

  it("liste les membres pour un viewer", async () => {
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");

    const response = await api.request(`/api/v1/workspaces/${owner.workspaceId}/members`, {
      authorization: await token(viewer),
    });

    expect(response.status).toBe(200);
    const list = workspaceMemberListResponseSchema.parse(response.body);
    expect(list.items).toHaveLength(2);
    expect(list.items.map((member) => member.role).sort()).toEqual(["OWNER", "VIEWER"]);
  });

  it("refuse un non-membre sans révéler l'espace", async () => {
    const stranger = await api.createWorkspace("etranger");

    const response = await api.request(`/api/v1/workspaces/${owner.workspaceId}/members`, {
      authorization: await token(stranger),
    });

    expect(response.status).toBe(404);
  });

  it("laisse le propriétaire nommer un administrateur", async () => {
    const member = await api.addMember(owner.workspaceId, "MEMBER");

    const response = await api.request(
      `/api/v1/workspaces/${owner.workspaceId}/members/${member.userId}`,
      { method: "PATCH", authorization: await token(owner), body: { role: "ADMIN" } },
    );

    expect(response.status).toBe(200);
    expect(workspaceMemberSchema.parse(response.body).role).toBe("ADMIN");
  });

  it("refuse à un membre de changer un rôle", async () => {
    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const target = await api.addMember(owner.workspaceId, "VIEWER");

    const response = await api.request(
      `/api/v1/workspaces/${owner.workspaceId}/members/${target.userId}`,
      { method: "PATCH", authorization: await token(member), body: { role: "MEMBER" } },
    );

    expect(response.status).toBe(403);
  });

  it("refuse à un administrateur de nommer un autre administrateur", async () => {
    const admin = await api.addMember(owner.workspaceId, "ADMIN");
    const target = await api.addMember(owner.workspaceId, "MEMBER");

    const response = await api.request(
      `/api/v1/workspaces/${owner.workspaceId}/members/${target.userId}`,
      { method: "PATCH", authorization: await token(admin), body: { role: "ADMIN" } },
    );

    expect(response.status).toBe(403);
  });

  it("ne modifie jamais le rôle du propriétaire", async () => {
    const admin = await api.addMember(owner.workspaceId, "ADMIN");

    const response = await api.request(
      `/api/v1/workspaces/${owner.workspaceId}/members/${owner.userId}`,
      { method: "PATCH", authorization: await token(admin), body: { role: "MEMBER" } },
    );

    expect(response.status).toBe(409);
  });

  it("refuse un VIEWER sur PATCH /tasks/:id et ne modifie rien", async () => {
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");
    const created = await api.request("/api/v1/tasks", {
      method: "POST",
      authorization: await token(owner),
      body: { title: "Intouchable" },
    });
    expect(created.status).toBe(201);
    const task = taskSchema.parse(created.body);

    const patch = await api.request(`/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      authorization: await token(viewer),
      headers: { "if-match": `"${task.version}"` },
      body: { title: "Modifiée" },
    });
    expect(patch.status).toBe(403);

    const reread = await api.request(`/api/v1/tasks/${task.id}`, {
      authorization: await token(owner),
    });
    expect(reread.status).toBe(200);
    const unchanged = taskSchema.parse(reread.body);
    expect(unchanged.title).toBe("Intouchable");
    expect(unchanged.version).toBe(task.version);
  });

  it("refuse un VIEWER sur /projects et ne modifie rien", async () => {
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");
    const created = await api.request("/api/v1/projects", {
      method: "POST",
      authorization: await token(owner),
      body: { name: "Projet lecture" },
    });
    expect(created.status).toBe(201);
    const project = projectSchema.parse(created.body);

    const patch = await api.request(`/api/v1/projects/${project.id}`, {
      method: "PATCH",
      authorization: await token(viewer),
      headers: { "if-match": `"${project.version}"` },
      body: { name: "Projet modifié" },
    });
    expect(patch.status).toBe(403);

    const reread = await api.request(`/api/v1/projects/${project.id}`, {
      authorization: await token(owner),
    });
    expect(reread.status).toBe(200);
    const unchanged = projectSchema.parse(reread.body);
    expect(unchanged.name).toBe("Projet lecture");
    expect(unchanged.version).toBe(project.version);
  });

  it("refuse un VIEWER sur /tags et ne modifie rien", async () => {
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");
    const created = await api.request("/api/v1/tags", {
      method: "POST",
      authorization: await token(owner),
      body: { name: "lecture", color: "blue" },
    });
    expect(created.status).toBe(201);
    const tag = tagSchema.parse(created.body);

    const patch = await api.request(`/api/v1/tags/${tag.id}`, {
      method: "PATCH",
      authorization: await token(viewer),
      body: { name: "renomme" },
    });
    expect(patch.status).toBe(403);

    const list = await api.request("/api/v1/tags", { authorization: await token(owner) });
    expect(list.status).toBe(200);
    const unchanged = tagListResponseSchema.parse(list.body).items.find(
      (item) => item.id === tag.id,
    );
    expect(unchanged?.name).toBe("lecture");
  });

  it("refuse un VIEWER sur une habitude et ne modifie rien", async () => {
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");
    const created = await api.request("/api/v1/habits", {
      method: "POST",
      authorization: await token(owner),
      body: { name: "Lire 10 pages" },
    });
    expect(created.status).toBe(201);
    const habit = habitListResponseSchema.parse(
      (await api.request("/api/v1/habits", { authorization: await token(owner) })).body,
    ).items.find((item) => item.name === "Lire 10 pages");
    expect(habit).toBeDefined();
    if (habit === undefined) return;

    const patch = await api.request(`/api/v1/habits/${habit.id}`, {
      method: "PATCH",
      authorization: await token(viewer),
      body: { name: "Renommée" },
    });
    expect(patch.status).toBe(403);

    const reread = habitListResponseSchema.parse(
      (await api.request("/api/v1/habits", { authorization: await token(owner) })).body,
    ).items.find((item) => item.id === habit.id);
    expect(reread?.name).toBe("Lire 10 pages");
  });

  it("refuse un VIEWER sur une vue sauvegardée et ne modifie rien", async () => {
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");
    const created = await api.request("/api/v1/saved-views", {
      method: "POST",
      authorization: await token(owner),
      body: { name: "Vue lecture", filters: {} },
    });
    expect(created.status).toBe(201);
    const view = savedViewSchema.parse(created.body);

    const patch = await api.request(`/api/v1/saved-views/${view.id}`, {
      method: "PATCH",
      authorization: await token(viewer),
      body: { name: "Vue modifiée" },
    });
    expect(patch.status).toBe(403);

    const reread = savedViewListResponseSchema
      .parse((await api.request("/api/v1/saved-views", { authorization: await token(owner) })).body)
      .items.find((item) => item.id === view.id);
    expect(reread?.name).toBe("Vue lecture");
  });

  it("refuse à un viewer de retirer un membre", async () => {
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");
    const target = await api.addMember(owner.workspaceId, "MEMBER");

    const response = await api.request(
      `/api/v1/workspaces/${owner.workspaceId}/members/${target.userId}`,
      { method: "DELETE", authorization: await token(viewer) },
    );

    expect(response.status).toBe(403);
  });

  it("laisse le propriétaire retirer un membre", async () => {
    const target = await api.addMember(owner.workspaceId, "MEMBER");

    const response = await api.request(
      `/api/v1/workspaces/${owner.workspaceId}/members/${target.userId}`,
      { method: "DELETE", authorization: await token(owner) },
    );
    expect(response.status).toBe(204);

    const list = await api.request(`/api/v1/workspaces/${owner.workspaceId}/members`, {
      authorization: await token(owner),
    });
    const members = workspaceMemberListResponseSchema.parse(list.body).items;
    expect(members.some((member) => member.userId === target.userId)).toBe(false);
  });
});
