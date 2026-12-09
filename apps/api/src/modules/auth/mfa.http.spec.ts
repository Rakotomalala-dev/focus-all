import {
  mfaEnrollResponseSchema,
  mfaStatusSchema,
  mfaVerifyResponseSchema,
  problemDetailsSchema,
} from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApi, type HttpResult, type TestApi } from "../../../test/helpers/test-api";
import { totpCode } from "./totp";

// RF-70 : parcours MFA complet en HTTP réel (Nest + Fastify + PostgreSQL) :
// inscription, confirmation par un code TOTP calculé, statut, code refusé puis
// désactivation. Le code est produit par la même implémentation RFC 6238 que le
// serveur, sans passer par une couche interne.
let api: TestApi;
let authorization = "";

function request(path: string, body?: unknown, method = "GET"): Promise<HttpResult> {
  return api.request(path, {
    method,
    authorization,
    ...(body === undefined ? {} : { body }),
  });
}

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("mfa-http"));
});

afterAll(async () => {
  await api?.close();
});

describe("MFA TOTP de bout en bout", () => {
  it("inscrit, confirme, refuse un mauvais code et désactive", async () => {
    const initial = await request("/api/v1/auth/mfa");
    expect(initial.status).toBe(200);
    expect(mfaStatusSchema.parse(initial.body).enabled).toBe(false);

    const enroll = await request("/api/v1/auth/mfa/enroll", undefined, "POST");
    expect(enroll.status).toBe(201);
    const { secret, otpauthUri } = mfaEnrollResponseSchema.parse(enroll.body);
    expect(otpauthUri).toContain("otpauth://totp/");
    expect(secret.length).toBeGreaterThan(15);

    const wrong = await request("/api/v1/auth/mfa/verify", { code: "000000" }, "POST");
    expect(wrong.status).toBe(400);
    expect(problemDetailsSchema.parse(wrong.body).messageKey).toBe("mfa.invalid_code");

    const verify = await request(
      "/api/v1/auth/mfa/verify",
      { code: totpCode(secret, Date.now()) },
      "POST",
    );
    expect(verify.status).toBe(200);
    const { recoveryCodes } = mfaVerifyResponseSchema.parse(verify.body);
    expect(recoveryCodes).toHaveLength(10);

    const enabled = mfaStatusSchema.parse((await request("/api/v1/auth/mfa")).body);
    expect(enabled.enabled).toBe(true);
    expect(enabled.recoveryCodesRemaining).toBe(10);

    const badDisable = await request("/api/v1/auth/mfa", { code: "000000" }, "DELETE");
    expect(badDisable.status).toBe(400);

    const disable = await request(
      "/api/v1/auth/mfa",
      { code: totpCode(secret, Date.now()) },
      "DELETE",
    );
    expect(disable.status).toBe(204);

    const disabled = mfaStatusSchema.parse((await request("/api/v1/auth/mfa")).body);
    expect(disabled.enabled).toBe(false);
  });

  it("refuse une confirmation sans inscription préalable", async () => {
    const other = await api.bearerToken(await api.createWorkspace("mfa-http-late"));

    const verify = await api.request("/api/v1/auth/mfa/verify", {
      method: "POST",
      authorization: other,
      body: { code: "123456" },
    });

    expect(verify.status).toBe(400);
    expect(problemDetailsSchema.parse(verify.body).messageKey).toBe("mfa.not_enrolled");
  });
});
