import { notificationListResponseSchema, notificationReadAllResponseSchema } from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type HttpResult, type RequestOptions, type TestApi } from "../../../test/helpers/test-api";

// RF-53 : historique in-app, état lu/non lu, et cloisonnement par utilisateur.
let api: TestApi;
let authorization = "";
let workspaceId = "";
let userId = "";

function request(
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

beforeAll(async () => {
  api = await startTestApi();
  const workspace = await api.createWorkspace("notifications");
  workspaceId = workspace.workspaceId;
  userId = workspace.userId;
  authorization = await api.bearerToken(workspace);
});

afterAll(async () => {
  await api?.close();
});

async function record(title: string): Promise<string> {
  await api.notifications.record({
    workspaceId,
    userId,
    kind: "REMINDER",
    title,
    body: "Une tâche arrive à échéance.",
    taskId: null,
  });
  const list = notificationListResponseSchema.parse((await request("/api/v1/notifications")).body);
  const item = list.items.find((candidate) => candidate.title === title);
  expect(item).toBeDefined();
  return item?.id ?? "";
}

describe("centre de notifications", () => {
  it("liste du plus récent au plus ancien avec le compteur non lues", async () => {
    const first = await record("Rappel un");
    const second = await record("Rappel deux");

    const list = notificationListResponseSchema.parse(
      (await request("/api/v1/notifications")).body,
    );
    expect(list.unreadCount).toBe(2);
    expect(list.items[0]?.id).toBe(second);
    expect(list.items[1]?.id).toBe(first);
    expect(list.items[0]?.readAt).toBeNull();
  });

  it("marque une notification lue, puis toutes", async () => {
    const list = notificationListResponseSchema.parse(
      (await request("/api/v1/notifications")).body,
    );
    const target = list.items[0]?.id ?? "";

    expect((await request(`/api/v1/notifications/${target}/read`, { method: "PATCH" })).status).toBe(204);
    // Second appel : idempotent.
    expect((await request(`/api/v1/notifications/${target}/read`, { method: "PATCH" })).status).toBe(204);

    const afterOne = notificationListResponseSchema.parse(
      (await request("/api/v1/notifications?unreadOnly=true")).body,
    );
    expect(afterOne.unreadCount).toBe(list.unreadCount - 1);
    expect(afterOne.items.every((item) => item.readAt === null)).toBe(true);

    const readAll = notificationReadAllResponseSchema.parse(
      (await request("/api/v1/notifications/read-all", { method: "POST" })).body,
    );
    expect(readAll.updated).toBeGreaterThan(0);

    const afterAll = notificationListResponseSchema.parse(
      (await request("/api/v1/notifications")).body,
    );
    expect(afterAll.unreadCount).toBe(0);
  });

  it("refuse de lire la notification d'un autre compte", async () => {
    const mine = await record("Rappel privé");
    const other = await api.bearerToken(await api.createWorkspace("notifications-other"));

    const forbidden = await api.request(`/api/v1/notifications/${mine}/read`, {
      method: "PATCH",
      authorization: other,
    });
    expect(forbidden.status).toBe(404);

    const otherList = notificationListResponseSchema.parse(
      (await api.request("/api/v1/notifications", { authorization: other })).body,
    );
    expect(otherList.items).toHaveLength(0);
  });
});
