import {
  problemDetailsSchema,
  savedViewListResponseSchema,
  savedViewSchema,
} from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  startTestApi,
  type HttpResult,
  type RequestOptions,
  type TestApi,
} from "../../../test/helpers/test-api";

// RF-14 : vraie application Nest + Fastify + PostgreSQL éphémère. Chaque
// fichier possède son workspace, donc les compteurs ne dépendent pas des autres
// suites exécutées en parallèle.
let api: TestApi;
let authorization = "";

function request(
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("saved-views-http"));
});

afterAll(async () => {
  await api?.close();
});

describe("vues sauvegardées", () => {
  it("crée, liste, épingle et supprime une vue", async () => {
    const created = await request("/api/v1/saved-views", {
      method: "POST",
      body: {
        name: "Urgent sans projet",
        filters: { priority: "URGENT", inbox: true, sort: "DUE_DATE" },
      },
    });
    expect(created.status).toBe(201);
    const view = savedViewSchema.parse(created.body);
    expect(view.name).toBe("Urgent sans projet");
    expect(view.filters).toEqual({ priority: "URGENT", inbox: true, sort: "DUE_DATE" });
    expect(view.pinned).toBe(false);

    const listed = await request("/api/v1/saved-views");
    expect(listed.status).toBe(200);
    const list = savedViewListResponseSchema.parse(listed.body);
    expect(list.items.map((item) => item.id)).toContain(view.id);

    const pinned = await request(`/api/v1/saved-views/${view.id}`, {
      method: "PATCH",
      body: { pinned: true },
    });
    expect(pinned.status).toBe(200);
    expect(savedViewSchema.parse(pinned.body).pinned).toBe(true);

    const removed = await request(`/api/v1/saved-views/${view.id}`, { method: "DELETE" });
    expect(removed.status).toBe(204);

    const after = savedViewListResponseSchema.parse(
      (await request("/api/v1/saved-views")).body,
    );
    expect(after.items.map((item) => item.id)).not.toContain(view.id);
  });

  it("refuse un nom déjà pris en 409", async () => {
    const first = await request("/api/v1/saved-views", {
      method: "POST",
      body: { name: "Semaine", filters: {} },
    });
    expect(first.status).toBe(201);

    const duplicate = await request("/api/v1/saved-views", {
      method: "POST",
      body: { name: "Semaine", filters: {} },
    });

    expect(duplicate.status).toBe(409);
    expect(problemDetailsSchema.parse(duplicate.body).code).toBe("REQUEST_REJECTED");
  });

  it("refuse un filtre inconnu et une mise à jour vide en 400", async () => {
    const invalid = await request("/api/v1/saved-views", {
      method: "POST",
      body: { name: "Invalide", filters: { status: "ARCHIVED" } },
    });
    expect(invalid.status).toBe(400);
    expect(problemDetailsSchema.parse(invalid.body).code).toBe("VALIDATION_FAILED");

    const created = savedViewSchema.parse(
      (
        await request("/api/v1/saved-views", {
          method: "POST",
          body: { name: "À vider", filters: {} },
        })
      ).body,
    );
    const empty = await request(`/api/v1/saved-views/${created.id}`, {
      method: "PATCH",
      body: {},
    });
    expect(empty.status).toBe(400);
    expect(problemDetailsSchema.parse(empty.body).code).toBe("VALIDATION_FAILED");
  });

  it("n'expose ni ne modifie les vues d'un autre workspace", async () => {
    const created = savedViewSchema.parse(
      (
        await request("/api/v1/saved-views", {
          method: "POST",
          body: { name: "Privée", filters: { priority: "HIGH" } },
        })
      ).body,
    );

    const otherAuth = await api.bearerToken(await api.createWorkspace("saved-views-other"));

    const otherList = savedViewListResponseSchema.parse(
      (await api.request("/api/v1/saved-views", { authorization: otherAuth })).body,
    );
    expect(otherList.items).toEqual([]);

    const otherPatch = await api.request(`/api/v1/saved-views/${created.id}`, {
      method: "PATCH",
      authorization: otherAuth,
      body: { pinned: true },
    });
    expect(otherPatch.status).toBe(404);

    const otherDelete = await api.request(`/api/v1/saved-views/${created.id}`, {
      method: "DELETE",
      authorization: otherAuth,
    });
    expect(otherDelete.status).toBe(404);
  });
});
