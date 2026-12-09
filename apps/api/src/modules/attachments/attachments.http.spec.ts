import { attachmentContentSchema, attachmentListResponseSchema, attachmentSchema } from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type HttpResult, type RequestOptions, type TestApi } from "../../../test/helpers/test-api";

// RF-21 : une pièce jointe est créée, listée, relue et supprimée, et reste
// invisible depuis un autre workspace.
let api: TestApi;
let authorization = "";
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
  authorization = await api.bearerToken(await api.createWorkspace("attachments"));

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
