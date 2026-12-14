import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { taskSchema, type WorkspaceRole } from "@focus/contracts";
import { startTestApi, type TestApi, type TestWorkspace } from "../../../test/helpers/test-api";

// RF-80 : matrice de permissions exhaustive, quatre rôles × douze actions.
// Toute décision de rôle est prise côté serveur ; ce fichier vérifie le statut
// réel de chaque combinaison, y compris les refus.
const ROLES: readonly WorkspaceRole[] = ["OWNER", "ADMIN", "MEMBER", "VIEWER"];
const FORBIDDEN = 403;

type Actor = {
  readonly membership: TestWorkspace;
  readonly token: string;
};

type Action = {
  readonly name: string;
  /** Rôles attendus en succès ; les autres doivent recevoir 403. */
  readonly allowed: readonly WorkspaceRole[];
  readonly successStatus: number;
  readonly run: (actor: Actor, role: WorkspaceRole) => Promise<number>;
};

describe("Matrice de permissions (RF-80)", () => {
  let api: TestApi;
  let workspaceId: string;
  let owner: TestWorkspace;
  let counter = 0;
  const actors = new Map<WorkspaceRole, Actor>();

  function unique(prefix: string): string {
    counter += 1;
    return `${prefix} ${counter}`;
  }

  async function tokenOf(membership: TestWorkspace): Promise<string> {
    return api.bearerToken({
      userId: membership.userId,
      workspaceId: membership.workspaceId,
    });
  }

  // Un VIEWER ne peut pas créer sa propre tâche : la tâche de support vient du
  // propriétaire, le refus testé reste celui de l'action visée.
  async function createTask(
    actor: Actor,
    role: WorkspaceRole,
  ): Promise<{ id: string; version: number }> {
    const ownerActor = actors.get("OWNER");
    if (ownerActor === undefined) {
      throw new Error("acteur OWNER absent");
    }
    const creator = role === "VIEWER" ? ownerActor : actor;
    const response = await api.request("/api/v1/tasks", {
      method: "POST",
      authorization: creator.token,
      body: { title: unique("Tâche matrice") },
    });
    expect(response.status).toBe(201);
    const task = taskSchema.parse(response.body);
    return { id: task.id, version: task.version };
  }

  const actions: readonly Action[] = [
    {
      name: "task.create",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 201,
      run: async (actor) =>
        (
          await api.request("/api/v1/tasks", {
            method: "POST",
            authorization: actor.token,
            body: { title: unique("Création") },
          })
        ).status,
    },
    {
      name: "task.update",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 200,
      run: async (actor, role) => {
        const task = await createTask(actor, role);
        return (
          await api.request(`/api/v1/tasks/${task.id}`, {
            method: "PATCH",
            authorization: actor.token,
            body: { version: task.version, title: unique("Modifiée") },
          })
        ).status;
      },
    },
    {
      name: "task.complete",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 200,
      run: async (actor, role) => {
        const task = await createTask(actor, role);
        return (
          await api.request(`/api/v1/tasks/${task.id}`, {
            method: "PATCH",
            authorization: actor.token,
            body: { version: task.version, status: "DONE" },
          })
        ).status;
      },
    },
    {
      name: "task.delete",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 204,
      run: async (actor, role) => {
        const task = await createTask(actor, role);
        return (
          await api.request(`/api/v1/tasks/${task.id}?version=${task.version}`, {
            method: "DELETE",
            authorization: actor.token,
          })
        ).status;
      },
    },
    {
      name: "project.create",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 201,
      run: async (actor) =>
        (
          await api.request("/api/v1/projects", {
            method: "POST",
            authorization: actor.token,
            body: { name: unique("Projet"), color: "blue" },
          })
        ).status,
    },
    {
      name: "tag.create",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 201,
      run: async (actor) =>
        (
          await api.request("/api/v1/tags", {
            method: "POST",
            authorization: actor.token,
            body: { name: unique("tag") },
          })
        ).status,
    },
    {
      name: "comment.create",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 201,
      run: async (actor, role) => {
        const task = await createTask(actor, role);
        return (
          await api.request(`/api/v1/tasks/${task.id}/comments`, {
            method: "POST",
            authorization: actor.token,
            body: { body: "Commentaire de matrice" },
          })
        ).status;
      },
    },
    {
      name: "timeEntry.create",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 201,
      run: async (actor, role) => {
        const task = await createTask(actor, role);
        return (
          await api.request("/api/v1/time-entries/manual", {
            method: "POST",
            authorization: actor.token,
            body: { taskId: task.id, durationSeconds: 60, source: "MANUAL" },
          })
        ).status;
      },
    },
    {
      name: "focusSession.create",
      allowed: ["OWNER", "ADMIN", "MEMBER"],
      successStatus: 201,
      run: async (actor) =>
        (
          await api.request("/api/v1/focus-sessions", {
            method: "POST",
            authorization: actor.token,
            body: { plannedSeconds: 60 },
          })
        ).status,
    },
    {
      name: "workspace.inviteCode",
      allowed: ["OWNER", "ADMIN"],
      successStatus: 201,
      run: async (actor) =>
        (
          await api.request(`/api/v1/workspaces/${workspaceId}/invite-code`, {
            method: "POST",
            authorization: actor.token,
            body: { role: "MEMBER" },
          })
        ).status,
    },
    {
      name: "workspace.updateMemberRole",
      allowed: ["OWNER", "ADMIN"],
      successStatus: 200,
      run: async (actor) => {
        const target = await api.addMember(workspaceId, "MEMBER");
        return (
          await api.request(`/api/v1/workspaces/${workspaceId}/members/${target.userId}`, {
            method: "PATCH",
            authorization: actor.token,
            body: { role: "VIEWER" },
          })
        ).status;
      },
    },
    {
      name: "workspace.presence",
      allowed: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
      successStatus: 204,
      run: async (actor) =>
        (
          await api.request(`/api/v1/workspaces/${workspaceId}/presence`, {
            method: "POST",
            authorization: actor.token,
          })
        ).status,
    },
  ];

  const cases = actions.flatMap((action) =>
    ROLES.map((role) => ({
      action: action.name,
      role,
      expected: action.allowed.includes(role) ? action.successStatus : FORBIDDEN,
      run: action.run,
    })),
  );

  beforeAll(async () => {
    api = await startTestApi();
    owner = await api.createWorkspace("matrix-owner");
    workspaceId = owner.workspaceId;
    actors.set("OWNER", { membership: owner, token: await tokenOf(owner) });
    for (const role of ["ADMIN", "MEMBER", "VIEWER"] as const) {
      const membership = await api.addMember(workspaceId, role);
      actors.set(role, { membership, token: await tokenOf(membership) });
    }
  });

  afterAll(async () => {
    await api.close();
  });

  it("couvre 4 rôles × 12 actions", () => {
    expect(cases).toHaveLength(48);
    expect(new Set(actions.map((action) => action.name)).size).toBe(12);
  });

  it.each(cases)("$role · $action → $expected", async ({ role, expected, run }) => {
    const actor = actors.get(role);
    if (actor === undefined) {
      throw new Error(`acteur absent pour ${role}`);
    }
    expect(await run(actor, role)).toBe(expected);
  });
});
