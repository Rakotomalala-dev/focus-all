import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type TestApi } from "../../../test/helpers/test-api";

// RF-52/RF-45 : le worker tourne chaque heure, mais la décision d'envoi est
// prise par le service à 8 h locales. On force l'instant pour ne pas dépendre
// de l'horloge du poste. 7 décembre 2026 est un lundi.
let api: TestApi;
let authorization = "";

const MONDAY_8_UTC = new Date("2026-12-07T08:00:00.000Z");

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("digest"));
});

afterAll(async () => {
  await api?.close();
});

describe("résumés automatiques", () => {
  it("envoie le résumé quotidien et le bilan hebdomadaire aux comptes abonnés", async () => {
    const preferences = await api.request("/api/v1/notification-preferences", {
      method: "PATCH",
      authorization,
      body: { dailySummaryEnabled: true },
    });
    expect(preferences.status).toBe(200);

    const first = await api.stats.sendDueDigests(MONDAY_8_UTC);
    expect(first).toEqual({ dailySummaries: 1, weeklyReviews: 1 });

    const summary = api.mailbox.dailySummaries.at(-1);
    expect(summary?.date).toBe("2026-12-07");
    expect(summary?.to).toMatch(/@/);
    expect(api.mailbox.weeklyReviews.at(-1)?.weekStart).toBe("2026-12-07");

    const second = await api.stats.sendDueDigests(MONDAY_8_UTC);
    expect(second).toEqual({ dailySummaries: 0, weeklyReviews: 0 });
  });

  it("n'envoie rien aux comptes qui n'ont pas activé le résumé", async () => {
    await api.bearerToken(await api.createWorkspace("digest-off"));

    await api.stats.sendDueDigests(new Date("2026-12-09T08:00:00.000Z"));

    // Un seul destinataire dans toute la boîte : le compte abonné. Le compte
    // créé sans préférence n'a rien reçu.
    const recipients = new Set(api.mailbox.dailySummaries.map((summary) => summary.to));
    expect(recipients.size).toBe(1);
  });
});
