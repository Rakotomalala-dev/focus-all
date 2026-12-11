import { describe, expect, it } from "vitest";
import { HealthService } from "./health.service";
import type { DatabaseProbe } from "./health.service";

const reachableDatabase: DatabaseProbe = { ping: () => Promise.resolve() };
const unreachableDatabase: DatabaseProbe = {
  ping: () => Promise.reject(new Error("connection refused")),
};

describe("HealthService", () => {
  it("rapporte un statut vivant avec un uptime positif ou nul", () => {
    const report = new HealthService(reachableDatabase).liveness();

    expect(report.status).toBe("ok");
    expect(report.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(Number.isNaN(Date.parse(report.timestamp))).toBe(false);
  });

  it("déclare la base up quand la sonde répond", async () => {
    const report = await new HealthService(reachableDatabase).readiness();

    expect(report.status).toBe("ok");
    expect(report.checks.database).toBe("up");
    expect(report.checks.redis).toBe("not_configured");
  });

  it("passe en degraded et database down quand la sonde échoue", async () => {
    const report = await new HealthService(unreachableDatabase).readiness();

    expect(report.status).toBe("degraded");
    expect(report.checks.database).toBe("down");
  });
});
