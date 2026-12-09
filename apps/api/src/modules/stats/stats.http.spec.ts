import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type TestApi } from "../../../test/helpers/test-api";

// RF-45 : le bilan hebdomadaire part réellement par le port e-mail, avec les
// chiffres de la semaine lue par `GET /stats/weekly`.
let api: TestApi;
let authorization = "";

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("stats-mail"));
});

afterAll(async () => {
  await api?.close();
});

describe("bilan hebdomadaire par e-mail", () => {
  it("envoie un message au compte connecté", async () => {
    const before = api.mailbox.weeklyReviews.length;

    const result = await api.request("/api/v1/stats/weekly/email", {
      method: "POST",
      authorization,
    });
    expect(result.status).toBe(202);

    const sent = api.mailbox.weeklyReviews.at(-1);
    expect(api.mailbox.weeklyReviews).toHaveLength(before + 1);
    expect(sent?.to).toMatch(/@/);
    expect(sent?.weekStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sent?.weekEnd).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sent?.completedTasks).toBe(0);
    expect(sent?.trackedSeconds).toBe(0);
  });

  it("refuse sans session", async () => {
    const result = await api.request("/api/v1/stats/weekly/email", { method: "POST" });
    expect(result.status).toBe(401);
  });
});
