import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  taskCommentListResponseSchema,
  taskCommentSchema,
  taskSchema,
  workspaceInvitationListResponseSchema,
  workspaceInvitationSchema,
  workspaceInviteCodeSchema,
  workspaceListResponseSchema,
  workspaceMemberListResponseSchema,
  workspaceMemberSchema,
  workspacePresenceListResponseSchema,
} from "@focus/contracts";
import { startTestApi, type TestApi, type TestWorkspace } from "../../../test/helpers/test-api";

// RF-80 : collaboration complète — invitation par e-mail, acceptation,
// présence, assignation et commentaires, avec les refus de rôle côté serveur.
describe("Collaboration (RF-80)", () => {
  let api: TestApi;
  let owner: TestWorkspace;

  function token(member: TestWorkspace): Promise<string> {
    return api.bearerToken({ userId: member.userId, workspaceId: member.workspaceId });
  }

  async function emailOf(member: TestWorkspace): Promise<string> {
    const response = await api.request(`/api/v1/workspaces/${member.workspaceId}/members`, {
      authorization: await token(member),
    });
    expect(response.status).toBe(200);
    const members = workspaceMemberListResponseSchema.parse(response.body).items;
    const self = members.find((item) => item.userId === member.userId);
    if (self === undefined) {
      throw new Error("membre introuvable");
    }
    return self.email;
  }

  async function createTask(title: string): Promise<{ id: string; version: number }> {
    const response = await api.request("/api/v1/tasks", {
      method: "POST",
      authorization: await token(owner),
      body: { title },
    });
    expect(response.status).toBe(201);
    const task = taskSchema.parse(response.body);
    return { id: task.id, version: task.version };
  }

  beforeAll(async () => {
    api = await startTestApi();
    owner = await api.createWorkspace("collab-owner");
  });

  afterAll(async () => {
    await api.close();
  });

  it("liste les espaces de l'utilisateur et marque l'espace courant", async () => {
    const response = await api.request("/api/v1/workspaces", {
      authorization: await token(owner),
    });

    expect(response.status).toBe(200);
    const list = workspaceListResponseSchema.parse(response.body);
    const current = list.items.find((item) => item.id === owner.workspaceId);
    expect(current?.isCurrent).toBe(true);
    expect(current?.role).toBe("OWNER");
  });

  it("invite par e-mail, accepte le code et ajoute le membre", async () => {
    const guest = await api.createWorkspace("collab-invite");
    const guestEmail = await emailOf(guest);

    const invited = await api.request(`/api/v1/workspaces/${owner.workspaceId}/invitations`, {
      method: "POST",
      authorization: await token(owner),
      body: { email: guestEmail, role: "MEMBER" },
    });
    expect(invited.status).toBe(201);
    const invitation = workspaceInvitationSchema.parse(invited.body);
    expect(invitation.status).toBe("PENDING");
    expect(invitation.email).toBe(guestEmail);

    const sent = api.mailbox.lastWorkspaceInvitation();
    expect(sent?.to).toBe(guestEmail);
    if (sent === undefined) return;

    const accepted = await api.request("/api/v1/workspaces/invitations/accept", {
      method: "POST",
      authorization: await token(guest),
      body: { token: sent.token },
    });
    expect(accepted.status).toBe(201);
    expect(workspaceMemberSchema.parse(accepted.body).role).toBe("MEMBER");

    const members = await api.request(`/api/v1/workspaces/${owner.workspaceId}/members`, {
      authorization: await token(owner),
    });
    expect(
      workspaceMemberListResponseSchema
        .parse(members.body)
        .items.some((member) => member.userId === guest.userId),
    ).toBe(true);
  });

  it("refuse un code d'invitation déjà utilisé", async () => {
    const guest = await api.createWorkspace("collab-reuse");
    const guestEmail = await emailOf(guest);

    await api.request(`/api/v1/workspaces/${owner.workspaceId}/invitations`, {
      method: "POST",
      authorization: await token(owner),
      body: { email: guestEmail },
    });
    const sent = api.mailbox.lastWorkspaceInvitation();
    if (sent === undefined) return;

    const first = await api.request("/api/v1/workspaces/invitations/accept", {
      method: "POST",
      authorization: await token(guest),
      body: { token: sent.token },
    });
    expect(first.status).toBe(201);

    const second = await api.request("/api/v1/workspaces/invitations/accept", {
      method: "POST",
      authorization: await token(guest),
      body: { token: sent.token },
    });
    expect(second.status).toBe(404);
  });

  it("crée un code partageable et l'accepte avec un autre compte", async () => {
    const guest = await api.createWorkspace("collab-code");

    const created = await api.request(`/api/v1/workspaces/${owner.workspaceId}/invite-code`, {
      method: "POST",
      authorization: await token(owner),
      body: { role: "VIEWER" },
    });
    expect(created.status).toBe(201);
    const { code, invitation } = workspaceInviteCodeSchema.parse(created.body);
    expect(invitation.email).toBeNull();
    expect(invitation.status).toBe("PENDING");
    expect(invitation.role).toBe("VIEWER");

    // Le code s'accepte sans correspondance d'adresse : le compte garde son
    // identité, il gagne seulement une adhésion.
    const joined = await api.request("/api/v1/workspaces/invitations/accept", {
      method: "POST",
      authorization: await token(guest),
      body: { token: code },
    });
    expect(joined.status).toBe(201);
    expect(workspaceMemberSchema.parse(joined.body).role).toBe("VIEWER");

    const reuse = await api.request("/api/v1/workspaces/invitations/accept", {
      method: "POST",
      authorization: await token(guest),
      body: { token: code },
    });
    expect(reuse.status).toBe(404);
  });

  it("refuse à un membre de créer un code de partage", async () => {
    const member = await api.addMember(owner.workspaceId, "MEMBER");

    const response = await api.request(`/api/v1/workspaces/${owner.workspaceId}/invite-code`, {
      method: "POST",
      authorization: await token(member),
      body: { role: "MEMBER" },
    });
    expect(response.status).toBe(403);
  });

  it("refuse une invitation à une adresse qui n'est pas celle du compte", async () => {
    const stranger = await api.createWorkspace("collab-stranger");

    await api.request(`/api/v1/workspaces/${owner.workspaceId}/invitations`, {
      method: "POST",
      authorization: await token(owner),
      body: { email: "personne@focus.local" },
    });
    const sent = api.mailbox.lastWorkspaceInvitation();
    if (sent === undefined) return;

    const response = await api.request("/api/v1/workspaces/invitations/accept", {
      method: "POST",
      authorization: await token(stranger),
      body: { token: sent.token },
    });
    expect(response.status).toBe(403);
  });

  it("refuse à un membre et à un viewer d'inviter", async () => {
    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");

    for (const actor of [member, viewer]) {
      const response = await api.request(`/api/v1/workspaces/${owner.workspaceId}/invitations`, {
        method: "POST",
        authorization: await token(actor),
        body: { email: "autre@focus.local", role: "MEMBER" },
      });
      expect(response.status).toBe(403);
    }
  });

  it("liste et révoque les invitations pour un gestionnaire", async () => {
    const created = await api.request(`/api/v1/workspaces/${owner.workspaceId}/invitations`, {
      method: "POST",
      authorization: await token(owner),
      body: { email: "revoque@focus.local", role: "VIEWER" },
    });
    expect(created.status).toBe(201);
    const invitation = workspaceInvitationSchema.parse(created.body);

    const list = await api.request(`/api/v1/workspaces/${owner.workspaceId}/invitations`, {
      authorization: await token(owner),
    });
    expect(list.status).toBe(200);
    expect(
      workspaceInvitationListResponseSchema
        .parse(list.body)
        .items.some((item) => item.id === invitation.id),
    ).toBe(true);

    const revoked = await api.request(
      `/api/v1/workspaces/${owner.workspaceId}/invitations/${invitation.id}`,
      { method: "DELETE", authorization: await token(owner) },
    );
    expect(revoked.status).toBe(204);
  });

  it("signale la présence d'un membre qui bat et refuse un non-membre", async () => {
    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const stranger = await api.createWorkspace("collab-absent");

    const heartbeat = await api.request(`/api/v1/workspaces/${owner.workspaceId}/presence`, {
      method: "POST",
      authorization: await token(member),
    });
    expect(heartbeat.status).toBe(204);

    const list = await api.request(`/api/v1/workspaces/${owner.workspaceId}/presence`, {
      authorization: await token(owner),
    });
    expect(list.status).toBe(200);
    const mine = workspacePresenceListResponseSchema
      .parse(list.body)
      .items.find((item) => item.userId === member.userId);
    expect(mine?.isOnline).toBe(true);

    const forbidden = await api.request(`/api/v1/workspaces/${owner.workspaceId}/presence`, {
      method: "POST",
      authorization: await token(stranger),
    });
    expect(forbidden.status).toBe(404);
  });

  it("assigne une tâche à un membre et refuse un non-membre", async () => {
    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const task = await createTask("Tâche assignée");

    const assigned = await api.request(`/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      authorization: await token(owner),
      headers: { "if-match": `"${task.version}"` },
      body: { assigneeId: member.userId },
    });
    expect(assigned.status).toBe(200);
    expect(taskSchema.parse(assigned.body).assigneeId).toBe(member.userId);

    const stranger = await api.createWorkspace("collab-assign");
    const refused = await api.request(`/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      authorization: await token(owner),
      headers: { "if-match": `"${taskSchema.parse(assigned.body).version}"` },
      body: { assigneeId: stranger.userId },
    });
    expect(refused.status).toBe(400);
  });

  it("commente une tâche, refuse un viewer et permet à l'auteur de supprimer", async () => {
    const member = await api.addMember(owner.workspaceId, "MEMBER");
    const viewer = await api.addMember(owner.workspaceId, "VIEWER");
    const task = await createTask("Tâche commentée");

    const created = await api.request(`/api/v1/tasks/${task.id}/comments`, {
      method: "POST",
      authorization: await token(member),
      body: { body: "Premier commentaire" },
    });
    expect(created.status).toBe(201);
    const comment = taskCommentSchema.parse(created.body);
    expect(comment.authorId).toBe(member.userId);

    const forbidden = await api.request(`/api/v1/tasks/${task.id}/comments`, {
      method: "POST",
      authorization: await token(viewer),
      body: { body: "Commentaire interdit" },
    });
    expect(forbidden.status).toBe(403);

    const list = await api.request(`/api/v1/tasks/${task.id}/comments`, {
      authorization: await token(viewer),
    });
    expect(list.status).toBe(200);
    const comments = taskCommentListResponseSchema.parse(list.body).items;
    expect(comments).toHaveLength(1);

    const removed = await api.request(`/api/v1/tasks/${task.id}/comments/${comment.id}`, {
      method: "DELETE",
      authorization: await token(member),
    });
    expect(removed.status).toBe(204);

    const empty = await api.request(`/api/v1/tasks/${task.id}/comments`, {
      authorization: await token(owner),
    });
    expect(taskCommentListResponseSchema.parse(empty.body).items).toHaveLength(0);
  });
});
