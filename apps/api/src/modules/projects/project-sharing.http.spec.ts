import {
  problemDetailsSchema,
  projectListResponseSchema,
  projectMemberListResponseSchema,
  projectMemberSchema,
  projectSchema,
  taskListResponseSchema,
  taskSchema,
  type Project,
} from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  startTestApi,
  type HttpResult,
  type RequestOptions,
  type TestApi,
  type TestWorkspace,
} from "../../../test/helpers/test-api";

// RF-80 : le partage d'un projet est vérifié sur la vraie application Nest et
// PostgreSQL. Les règles testées sont celles qui protègent les données : un
// membre sans partage ne voit rien, un contributeur ne gère pas les membres et
// n'assigne pas, un inconnu n'apprend pas l'existence du projet.
let api: TestApi;

function request(
  authorization: string,
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

async function token(workspace: TestWorkspace): Promise<string> {
  return api.bearerToken(workspace);
}

async function createProject(authorization: string, name: string): Promise<Project> {
  const created = await request(authorization, "/api/v1/projects", {
    method: "POST",
    body: { name },
  });
  expect(created.status).toBe(201);
  return projectSchema.parse(created.body);
}

// L'adresse d'un membre se lit par l'API des membres du workspace : le harnais
// ne l'expose pas, et le test doit passer par le même chemin que le client.
async function emailOf(
  authorization: string,
  workspace: TestWorkspace,
  userId: string,
): Promise<string> {
  const members = await request(authorization, `/api/v1/workspaces/${workspace.workspaceId}/members`);
  expect(members.status).toBe(200);
  const items = (members.body as { items: readonly { userId: string; email: string }[] }).items;
  const found = items.find((item) => item.userId === userId);
  if (found === undefined) {
    throw new Error("membre du workspace introuvable");
  }
  return found.email;
}

beforeAll(async () => {
  api = await startTestApi();
});

afterAll(async () => {
  await api?.close();
});

describe("partage d'un projet", () => {
  it("enregistre le créateur comme gestionnaire et refuse un lecteur", async () => {
    const owner = await api.createWorkspace("sharing-owner");
    const ownerAuth = await token(owner);
    const project = await createProject(ownerAuth, "Projet partagé");

    const members = await request(ownerAuth, `/api/v1/projects/${project.id}/members`);
    expect(members.status).toBe(200);
    const parsed = projectMemberListResponseSchema.parse(members.body);
    expect(parsed.canManage).toBe(true);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0]?.userId).toBe(owner.userId);
    expect(parsed.items[0]?.role).toBe("MANAGER");

    const viewer = await api.addMember(owner.workspaceId, "VIEWER");
    const viewerAuth = await token(viewer);
    const forbidden = await request(viewerAuth, `/api/v1/projects/${project.id}/members`, {
      method: "POST",
      body: { email: "personne@focus.local", role: "CONTRIBUTOR" },
    });
    expect(forbidden.status).toBe(403);
    expect(problemDetailsSchema.parse(forbidden.body).code).toBe("FORBIDDEN");
  });

  it("limite un membre ordinaire aux projets partagés avec lui", async () => {
    const owner = await api.createWorkspace("sharing-scope");
    const ownerAuth = await token(owner);
    const shared = await createProject(ownerAuth, "Visible");
    const hidden = await createProject(ownerAuth, "Caché");

    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const memberAuth = await token(member);

    // Avant le partage, le membre ne voit aucun projet.
    const empty = projectListResponseSchema.parse(
      (await request(memberAuth, "/api/v1/projects")).body,
    );
    expect(empty.items).toEqual([]);
    expect((await request(memberAuth, `/api/v1/projects/${shared.id}`)).status).toBe(404);

    // Ajouter le membre le rend contributeur du seul projet partagé.
    const added = await request(ownerAuth, `/api/v1/projects/${shared.id}/members`, {
      method: "POST",
      body: { email: await emailOf(ownerAuth, owner, member.userId), role: "CONTRIBUTOR" },
    });
    expect(added.status).toBe(201);
    expect(projectMemberSchema.parse(added.body).role).toBe("CONTRIBUTOR");

    const list = projectListResponseSchema.parse(
      (await request(memberAuth, "/api/v1/projects")).body,
    );
    expect(list.items.map((project) => project.id)).toEqual([shared.id]);
    expect((await request(memberAuth, `/api/v1/projects/${hidden.id}`)).status).toBe(404);
    expect((await request(memberAuth, `/api/v1/projects/${shared.id}`)).status).toBe(200);

    // Le contributeur ne modifie ni le projet ni ses membres.
    expect(
      (
        await request(memberAuth, `/api/v1/projects/${shared.id}`, {
          method: "PATCH",
          body: { name: "Renommé par un contributeur", version: shared.version },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(memberAuth, `/api/v1/projects/${shared.id}/members`, {
          method: "POST",
          body: { email: "x@focus.local", role: "CONTRIBUTOR" },
        })
      ).status,
    ).toBe(403);
  });

  it("isole les tâches de deux projets partagés différemment", async () => {
    const owner = await api.createWorkspace("sharing-tasks");
    const ownerAuth = await token(owner);
    const first = await createProject(ownerAuth, "Équipe A");
    const second = await createProject(ownerAuth, "Équipe B");

    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const memberAuth = await token(member);
    const email = await emailOf(ownerAuth, owner, member.userId);
    await request(ownerAuth, `/api/v1/projects/${first.id}/members`, {
      method: "POST",
      body: { email, role: "CONTRIBUTOR" },
    });

    // Tâche du projet partagé : le contributeur la crée, la lit et la modifie.
    const created = await request(memberAuth, "/api/v1/tasks", {
      method: "POST",
      body: { title: "Tâche partagée", projectId: first.id },
    });
    expect(created.status).toBe(201);
    const task = taskSchema.parse(created.body);
    expect(task.createdBy).toBe(member.userId);

    const updated = await request(memberAuth, `/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      body: { status: "IN_PROGRESS", version: task.version },
    });
    expect(updated.status).toBe(200);

    // Tâche de l'autre projet : 404 côté membre ordinaire.
    const foreign = taskSchema.parse(
      (
        await request(ownerAuth, "/api/v1/tasks", {
          method: "POST",
          body: { title: "Tâche privée", projectId: second.id },
        })
      ).body,
    );
    expect((await request(memberAuth, `/api/v1/tasks/${foreign.id}`)).status).toBe(404);
    expect(
      (
        await request(memberAuth, `/api/v1/tasks/${foreign.id}`, {
          method: "PATCH",
          body: { title: "Volée", version: foreign.version },
        })
      ).status,
    ).toBe(404);

    // La liste ne contient que le projet partagé.
    const page = taskListResponseSchema.parse(
      (await request(memberAuth, "/api/v1/tasks")).body,
    );
    expect(page.items.map((item) => item.id)).toEqual([task.id]);

    // La recherche suit la même portée.
    const search = taskListResponseSchema.parse(
      (await request(memberAuth, "/api/v1/tasks?q=priv%C3%A9e")).body,
    );
    expect(search.items).toEqual([]);
  });

  it("réserve l'assignation au gestionnaire du projet et à ses membres", async () => {
    const owner = await api.createWorkspace("sharing-assign");
    const ownerAuth = await token(owner);
    const project = await createProject(ownerAuth, "Assignation");
    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const outsider = await api.addMember(owner.workspaceId, "MEMBER");
    const memberAuth = await token(member);
    const outsiderAuth = await token(outsider);

    const email = await emailOf(ownerAuth, owner, member.userId);
    await request(ownerAuth, `/api/v1/projects/${project.id}/members`, {
      method: "POST",
      body: { email, role: "CONTRIBUTOR" },
    });

    const task = taskSchema.parse(
      (
        await request(ownerAuth, "/api/v1/tasks", {
          method: "POST",
          body: { title: "À assigner", projectId: project.id },
        })
      ).body,
    );

    // Un contributeur ne choisit pas l'assigné.
    expect(
      (
        await request(memberAuth, `/api/v1/tasks/${task.id}`, {
          method: "PATCH",
          body: { assigneeId: member.userId, version: task.version },
        })
      ).status,
    ).toBe(403);

    // Le gestionnaire assigne à un membre du projet.
    const assigned = await request(ownerAuth, `/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      body: { assigneeId: member.userId, version: task.version },
    });
    expect(assigned.status).toBe(200);
    const assignedTask = taskSchema.parse(assigned.body);
    expect(assignedTask.assigneeId).toBe(member.userId);

    // Une personne hors du projet n'est pas assignable.
    const invalid = await request(ownerAuth, `/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      body: { assigneeId: outsider.userId, version: assignedTask.version },
    });
    expect(invalid.status).toBe(400);
    expect(problemDetailsSchema.parse(invalid.body).code).toBe("VALIDATION_FAILED");

    // L'étranger au projet ne voit ni ne modifie la tâche.
    expect((await request(outsiderAuth, `/api/v1/tasks/${task.id}`)).status).toBe(404);
  });

  it("change un rôle et retire l'accès", async () => {
    const owner = await api.createWorkspace("sharing-remove");
    const ownerAuth = await token(owner);
    const project = await createProject(ownerAuth, "Départ");
    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const memberAuth = await token(member);
    const email = await emailOf(ownerAuth, owner, member.userId);

    await request(ownerAuth, `/api/v1/projects/${project.id}/members`, {
      method: "POST",
      body: { email, role: "CONTRIBUTOR" },
    });

    const promoted = await request(
      ownerAuth,
      `/api/v1/projects/${project.id}/members/${member.userId}`,
      { method: "PATCH", body: { role: "MANAGER" } },
    );
    expect(promoted.status).toBe(200);
    expect(projectMemberSchema.parse(promoted.body).role).toBe("MANAGER");
    // Un gestionnaire du projet peut alors partager à son tour.
    const other = await api.addMember(owner.workspaceId, "MEMBER");
    expect(
      (
        await request(memberAuth, `/api/v1/projects/${project.id}/members`, {
          method: "POST",
          body: { email: await emailOf(ownerAuth, owner, other.userId), role: "CONTRIBUTOR" },
        })
      ).status,
    ).toBe(201);

    // Le propriétaire ne se retire pas lui-même, mais retire le membre.
    expect(
      (
        await request(ownerAuth, `/api/v1/projects/${project.id}/members/${owner.userId}`, {
          method: "DELETE",
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(ownerAuth, `/api/v1/projects/${project.id}/members/${member.userId}`, {
          method: "DELETE",
        })
      ).status,
    ).toBe(204);
    expect((await request(memberAuth, `/api/v1/projects/${project.id}`)).status).toBe(404);
  });

  it("refuse une adresse qui n'appartient pas au workspace", async () => {
    const owner = await api.createWorkspace("sharing-foreign-email");
    const ownerAuth = await token(owner);
    const project = await createProject(ownerAuth, "Fermé");
    const stranger = await api.createWorkspace("sharing-stranger");

    const response = await request(ownerAuth, `/api/v1/projects/${project.id}/members`, {
      method: "POST",
      body: { email: await emailOf(await token(stranger), stranger, stranger.userId) },
    });
    expect(response.status).toBe(400);
    expect(problemDetailsSchema.parse(response.body).code).toBe("VALIDATION_FAILED");
  });

  it("ne partage jamais un projet entre deux workspaces", async () => {
    const owner = await api.createWorkspace("sharing-cross-1");
    const other = await api.createWorkspace("sharing-cross-2");
    const ownerAuth = await token(owner);
    const otherAuth = await token(other);
    const project = await createProject(ownerAuth, "Cloisonné");

    expect(
      (await request(otherAuth, `/api/v1/projects/${project.id}/members`)).status,
    ).toBe(404);
    expect(
      (
        await request(otherAuth, `/api/v1/projects/${project.id}/members`, {
          method: "POST",
          body: { email: await emailOf(ownerAuth, owner, owner.userId), role: "MANAGER" },
        })
      ).status,
    ).toBe(404);
  });

  it("bascule vers un espace partagé et refuse un espace étranger", async () => {
    const owner = await api.createWorkspace("sharing-switch");
    const ownerAuth = await token(owner);
    const project = await createProject(ownerAuth, "Projet d'équipe");
    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const memberAuth = await token(member);
    await request(ownerAuth, `/api/v1/projects/${project.id}/members`, {
      method: "POST",
      body: { email: await emailOf(ownerAuth, owner, member.userId), role: "CONTRIBUTOR" },
    });

    // Un jeton signé pour l'espace partagé donne accès à ses projets.
    const switched = await request(memberAuth, "/api/v1/auth/workspaces/switch", {
      method: "POST",
      body: { workspaceId: owner.workspaceId },
    });
    expect(switched.status).toBe(200);
    const tokens = switched.body as { accessToken: string };
    const scoped = `Bearer ${tokens.accessToken}`;

    const after = projectListResponseSchema.parse(
      (await request(scoped, "/api/v1/projects")).body,
    );
    expect(after.items.map((item) => item.id)).toEqual([project.id]);

    const stranger = await api.createWorkspace("sharing-switch-stranger");
    const denied = await request(memberAuth, "/api/v1/auth/workspaces/switch", {
      method: "POST",
      body: { workspaceId: stranger.workspaceId },
    });
    expect(denied.status).toBe(404);
    expect(problemDetailsSchema.parse(denied.body).code).toBe("NOT_FOUND");
  });
});
