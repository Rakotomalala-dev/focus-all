import {
  attachmentContentSchema,
  attachmentListResponseSchema,
  attachmentSchema,
  authTokensSchema,
  meResponseSchema,
} from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type HttpResult, type RequestOptions, type TestApi } from "../../../test/helpers/test-api";

// RF-21 : une pièce jointe est créée, listée, relue et supprimée, et reste
// invisible depuis un autre workspace.
let api: TestApi;
let authorization = "";
let workspaceId = "";
let taskId = "";

const CONTENT = Buffer.from("bonjour le focus", "utf8").toString("base64");

function request(
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

beforeAll(async () => {
  api = await startTestApi();
  const workspace = await api.createWorkspace("attachments");
  workspaceId = workspace.workspaceId;
  authorization = await api.bearerToken(workspace);

  const task = await request("/api/v1/tasks", {
    method: "POST",
    body: { title: "Tâche avec pièce jointe" },
  });
  expect(task.status).toBe(201);
  taskId = (task.body as { id: string }).id;
});

afterAll(async () => {
  await api?.close();
});

describe("pièces jointes", () => {
  it("crée, liste, télécharge puis supprime", async () => {
    const upload = await request(`/api/v1/tasks/${taskId}/attachments`, {
      method: "POST",
      body: { fileName: "notes.txt", mimeType: "text/plain", contentBase64: CONTENT },
    });
    expect(upload.status).toBe(201);
    const attachment = attachmentSchema.parse(upload.body);
    expect(attachment.fileName).toBe("notes.txt");
    expect(attachment.sizeBytes).toBe(Buffer.from(CONTENT, "base64").length);

    const list = attachmentListResponseSchema.parse(
      (await request(`/api/v1/tasks/${taskId}/attachments`)).body,
    );
    expect(list.items.map((item) => item.id)).toContain(attachment.id);

    const download = await request(`/api/v1/attachments/${attachment.id}`);
    expect(download.status).toBe(200);
    expect(attachmentContentSchema.parse(download.body)).toEqual({
      fileName: "notes.txt",
      mimeType: "text/plain",
      contentBase64: CONTENT,
    });

    const remove = await request(`/api/v1/attachments/${attachment.id}`, { method: "DELETE" });
    expect(remove.status).toBe(204);

    const after = attachmentListResponseSchema.parse(
      (await request(`/api/v1/tasks/${taskId}/attachments`)).body,
    );
    expect(after.items).toHaveLength(0);
    expect((await request(`/api/v1/attachments/${attachment.id}`)).status).toBe(404);
  });

  it("accepte un fichier de plus de 1 Mo", async () => {
    // 1,5 Mo : au-dessus de la limite Fastify par défaut (1 Mio) mais sous le
    // plafond de 2 Mo du contrat.
    const big = Buffer.alloc(1_500_000, 97).toString("base64");
    const upload = await request(`/api/v1/tasks/${taskId}/attachments`, {
      method: "POST",
      body: { fileName: "gros.bin", mimeType: "application/octet-stream", contentBase64: big },
    });
    expect(upload.status).toBe(201);
    const attachment = attachmentSchema.parse(upload.body);
    expect(attachment.sizeBytes).toBe(1_500_000);

    const download = await request(`/api/v1/attachments/${attachment.id}`);
    expect(download.status).toBe(200);
    expect(attachmentContentSchema.parse(download.body).contentBase64).toBe(big);

    expect((await request(`/api/v1/attachments/${attachment.id}`, { method: "DELETE" })).status).toBe(204);
  });

  it("supprime le fichier du stockage à la suppression de la pièce jointe", async () => {
    const upload = await request(`/api/v1/tasks/${taskId}/attachments`, {
      method: "POST",
      body: { fileName: "fichier.txt", mimeType: "text/plain", contentBase64: CONTENT },
    });
    const attachment = attachmentSchema.parse(upload.body);
    const key = `${workspaceId}/${attachment.id}`;
    await expect(api.attachmentStorage.read(key)).resolves.toBeInstanceOf(Buffer);

    expect((await request(`/api/v1/attachments/${attachment.id}`, { method: "DELETE" })).status).toBe(204);
    await expect(api.attachmentStorage.read(key)).rejects.toThrow();
  });

  it("supprime les fichiers quand la tâche est purgée de la corbeille", async () => {
    const task = await request("/api/v1/tasks", {
      method: "POST",
      body: { title: "Tâche à purger" },
    });
    const purgeTaskId = (task.body as { id: string }).id;
    const upload = await request(`/api/v1/tasks/${purgeTaskId}/attachments`, {
      method: "POST",
      body: { fileName: "purge.txt", mimeType: "text/plain", contentBase64: CONTENT },
    });
    const attachment = attachmentSchema.parse(upload.body);
    const key = `${workspaceId}/${attachment.id}`;

    const remove = await request(`/api/v1/tasks/${purgeTaskId}?version=0`, { method: "DELETE" });
    expect(remove.status).toBe(204);

    const later = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000);
    await api.purgeTrash(workspaceId, later);

    await expect(api.attachmentStorage.read(key)).rejects.toThrow();
  });

  it("supprime les fichiers à la purge d'un compte supprimé", async () => {
    const email = `purge-${Date.now()}@focus.local`;
    const password = "MotDePasse123!";
    const register = await api.request("/api/v1/auth/register", {
      method: "POST",
      body: { email, password, displayName: "Compte à purger" },
    });
    expect(register.status).toBe(201);
    const { accessToken } = authTokensSchema.parse(register.body);
    const account = `Bearer ${accessToken}`;

    const me = meResponseSchema.parse(
      (await api.request("/api/v1/me", { authorization: account })).body,
    );
    const personal = me.workspaces.find((workspace) => workspace.isPersonal);
    expect(personal).toBeDefined();
    const accountWorkspaceId = personal?.id ?? "";

    const task = await api.request("/api/v1/tasks", {
      method: "POST",
      authorization: account,
      body: { title: "Tâche du compte purgé" },
    });
    expect(task.status).toBe(201);
    const accountTaskId = (task.body as { id: string }).id;

    const upload = await api.request(`/api/v1/tasks/${accountTaskId}/attachments`, {
      method: "POST",
      authorization: account,
      body: { fileName: "compte.txt", mimeType: "text/plain", contentBase64: CONTENT },
    });
    const attachment = attachmentSchema.parse(upload.body);
    const key = `${accountWorkspaceId}/${attachment.id}`;
    await expect(api.attachmentStorage.read(key)).resolves.toBeInstanceOf(Buffer);

    const deleted = await api.request("/api/v1/me", {
      method: "DELETE",
      authorization: account,
      body: { password, confirmation: "DELETE" },
    });
    expect(deleted.status).toBe(204);

    // Au-delà des 30 jours de rétention, la purge supprime le compte.
    await api.purgeAccounts(new Date(Date.now() + 31 * 24 * 60 * 60 * 1000));

    await expect(api.attachmentStorage.read(key)).rejects.toThrow();
  });

  it("refuse un contenu qui n'est pas du base64", async () => {
    const upload = await request(`/api/v1/tasks/${taskId}/attachments`, {
      method: "POST",
      body: { fileName: "x.txt", mimeType: "text/plain", contentBase64: "pas-du-base64!" },
    });
    expect(upload.status).toBe(400);
  });

  it("cache les pièces jointes d'un autre workspace", async () => {
    const upload = await request(`/api/v1/tasks/${taskId}/attachments`, {
      method: "POST",
      body: { fileName: "secret.txt", mimeType: "text/plain", contentBase64: CONTENT },
    });
    const attachment = attachmentSchema.parse(upload.body);

    const other = await api.bearerToken(await api.createWorkspace("attachments-other"));
    const download = await api.request(`/api/v1/attachments/${attachment.id}`, {
      authorization: other,
    });
    expect(download.status).toBe(404);

    const list = await api.request(`/api/v1/tasks/${taskId}/attachments`, {
      authorization: other,
    });
    expect(list.status).toBe(404);
  });
});
