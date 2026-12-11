import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type TestApi } from "../../../test/helpers/test-api";
import type { DatabaseProbe } from "./health.service";

// La sonde est un port : le cas « base en panne » se joue avec un ping rejeté,
// sans couper la connexion qui a servi à démarrer l'application (doc 03 §2.6).
const failingDatabase: DatabaseProbe = {
  ping: () => Promise.reject(new Error("database unreachable")),
};

describe("GET /health/ready — base disponible", () => {
  let api: TestApi;

  beforeAll(async () => {
    api = await startTestApi();
  });

  afterAll(async () => {
    await api.close();
  });

  it("répond 200 avec database up et redis not_configured", async () => {
    const response = await api.request("/health/ready");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "ok",
      checks: { database: "up", redis: "not_configured" },
    });
  });
});

describe("GET /health/ready — base en panne", () => {
  let api: TestApi;

  beforeAll(async () => {
    api = await startTestApi({ databaseProbe: failingDatabase });
  });

  afterAll(async () => {
    await api.close();
  });

  it("répond 503 avec database down", async () => {
    const response = await api.request("/health/ready");

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      status: "degraded",
      checks: { database: "down" },
    });
  });

  it("laisse la liveness à 200 : le processus est vivant", async () => {
    const response = await api.request("/health");

    expect(response.status).toBe(200);
  });
});
