import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authTokensSchema, meResponseSchema } from "@focus/contracts";
import { startTestApi, type TestApi } from "../../../test/helpers/test-api";

// RF-05 : le faux fournisseur Google remplace le port HTTP ; aucun test ne sort
// sur le réseau. Chaque instance d'API porte un profil distinct pour couvrir la
// liaison d'un compte existant et la création d'un compte neuf.
const stamp = Date.now();
const linkedEmail = `oauth-lie-${stamp}@focus.local`;
const createdEmail = `oauth-neuf-${stamp}@focus.local`;
const passwordEmail = `oauth-mdp-${stamp}@focus.local`;
const setPasswordEmail = `oauth-set-${stamp}@focus.local`;
const changePasswordEmail = `oauth-change-${stamp}@focus.local`;

async function stateOf(api: TestApi): Promise<string> {
  const start = await api.request("/api/v1/auth/oauth/google", { redirect: "manual" });
  expect(start.status).toBe(302);
  const location = start.headers.get("location") ?? "";
  expect(location.startsWith("https://accounts.google.test/authorize")).toBe(true);
  return new URL(location).searchParams.get("state") ?? "";
}

async function oauthCodeOf(api: TestApi, code = "code-google-valide"): Promise<URL> {
  const state = await stateOf(api);
  const callback = await api.request(
    `/api/v1/auth/oauth/google/callback?code=${code}&state=${encodeURIComponent(state)}`,
    { redirect: "manual" },
  );
  expect(callback.status).toBe(302);
  return new URL(callback.headers.get("location") ?? "");
}

describe("OAuth Google (RF-05)", () => {
  let linked: TestApi;
  let created: TestApi;
  let setPassword: TestApi;

  beforeAll(async () => {
    linked = await startTestApi({
      googleProfile: {
        subject: `google-lie-${stamp}`,
        email: linkedEmail,
        displayName: "Compte lié",
        avatarUrl: null,
      },
    });
    created = await startTestApi({
      googleProfile: {
        subject: `google-neuf-${stamp}`,
        email: createdEmail,
        displayName: "Compte neuf",
        avatarUrl: null,
      },
    });
    setPassword = await startTestApi({
      googleProfile: {
        subject: `google-set-${stamp}`,
        email: setPasswordEmail,
        displayName: "Compte sans mot de passe",
        avatarUrl: null,
      },
    });
  });

  afterAll(async () => {
    await linked.deleteAccount(linkedEmail);
    await created.deleteAccount(createdEmail);
    await created.deleteAccount(passwordEmail);
    await setPassword.deleteAccount(setPasswordEmail);
    await created.deleteAccount(changePasswordEmail);
    await linked.close();
    await created.close();
    await setPassword.close();
  });

  it("démarre le flux avec un state signé", async () => {
    const state = await stateOf(linked);

    expect(state.length).toBeGreaterThan(20);
  });

  it("crée un compte et une session au premier retour", async () => {
    const target = await oauthCodeOf(created);
    expect(`${target.origin}${target.pathname}`).toBe("http://localhost:8081/login");
    const oauthCode = target.searchParams.get("oauthCode") ?? "";
    expect(oauthCode.length).toBeGreaterThan(20);

    const exchange = await created.request("/api/v1/auth/oauth/exchange", {
      method: "POST",
      body: { code: oauthCode },
    });
    expect(exchange.status).toBe(200);
    const tokens = authTokensSchema.parse(exchange.body);

    const me = await created.request("/api/v1/me", {
      authorization: `Bearer ${tokens.accessToken}`,
    });
    expect(me.status).toBe(200);
    expect(meResponseSchema.parse(me.body).email).toBe(createdEmail);
    // RF-05 : le client doit savoir qu'il n'y a pas de mot de passe.
    expect(meResponseSchema.parse(me.body).hasPassword).toBe(false);
  });

  it("relie un compte existant par e-mail vérifié", async () => {
    const register = await linked.request("/api/v1/auth/register", {
      method: "POST",
      body: { email: linkedEmail, password: "MotDePasse123!" },
    });
    expect(register.status).toBe(201);
    const registered = authTokensSchema.parse(register.body);
    const before = meResponseSchema.parse(
      (
        await linked.request("/api/v1/me", {
          authorization: `Bearer ${registered.accessToken}`,
        })
      ).body,
    );

    const target = await oauthCodeOf(linked);
    const exchange = await linked.request("/api/v1/auth/oauth/exchange", {
      method: "POST",
      body: { code: target.searchParams.get("oauthCode") ?? "" },
    });
    expect(exchange.status).toBe(200);
    const tokens = authTokensSchema.parse(exchange.body);

    const after = meResponseSchema.parse(
      (await linked.request("/api/v1/me", { authorization: `Bearer ${tokens.accessToken}` })).body,
    );
    // Même compte, pas de doublon : l'e-mail Google est vérifié.
    expect(after.id).toBe(before.id);
  });

  it("refuse un state absent et renvoie l'erreur à l'application", async () => {
    const callback = await linked.request(
      "/api/v1/auth/oauth/google/callback?code=code-google-valide",
      { redirect: "manual" },
    );

    expect(callback.status).toBe(302);
    const target = new URL(callback.headers.get("location") ?? "");
    expect(target.searchParams.get("oauthError")).toBe("auth.oauth_failed");
    expect(target.searchParams.get("oauthCode")).toBeNull();
  });

  it("refuse un code Google invalide", async () => {
    const target = await oauthCodeOf(created, "code-inconnu");

    expect(target.searchParams.get("oauthError")).toBe("auth.oauth_failed");
    expect(target.searchParams.get("oauthCode")).toBeNull();
  });

  it("refuse un jeton d'échange forgé", async () => {
    const exchange = await created.request("/api/v1/auth/oauth/exchange", {
      method: "POST",
      body: { code: "jeton-forge-000000000000000000000000" },
    });

    expect(exchange.status).toBe(401);
  });

  it("exige le mot de passe pour un compte classique", async () => {
    const register = await created.request("/api/v1/auth/register", {
      method: "POST",
      body: { email: passwordEmail, password: "MotDePasse123!" },
    });
    expect(register.status).toBe(201);
    const tokens = authTokensSchema.parse(register.body);
    const me = await created.request("/api/v1/me", {
      authorization: `Bearer ${tokens.accessToken}`,
    });
    expect(meResponseSchema.parse(me.body).hasPassword).toBe(true);

    const deletion = await created.request("/api/v1/me", {
      method: "DELETE",
      authorization: `Bearer ${tokens.accessToken}`,
      body: { confirmation: "DELETE" },
    });

    expect(deletion.status).toBe(400);
  });

  it("exige le mot de passe actuel d'un compte classique", async () => {
    const register = await created.request("/api/v1/auth/register", {
      method: "POST",
      body: { email: changePasswordEmail, password: "MotDePasse123!" },
    });
    expect(register.status).toBe(201);
    const tokens = authTokensSchema.parse(register.body);

    const change = await created.request("/api/v1/auth/password/change", {
      method: "POST",
      authorization: `Bearer ${tokens.accessToken}`,
      body: { newPassword: "NouveauMotDePasse123!" },
    });

    expect(change.status).toBe(400);
  });

  it("définit un premier mot de passe sans mot de passe actuel", async () => {
    const target = await oauthCodeOf(setPassword);
    const exchange = await setPassword.request("/api/v1/auth/oauth/exchange", {
      method: "POST",
      body: { code: target.searchParams.get("oauthCode") ?? "" },
    });
    const tokens = authTokensSchema.parse(exchange.body);
    const authorization = `Bearer ${tokens.accessToken}`;

    const change = await setPassword.request("/api/v1/auth/password/change", {
      method: "POST",
      authorization,
      body: { newPassword: "MotDePasse123!" },
    });
    expect(change.status).toBe(204);

    // Le compte a maintenant un mot de passe utilisable.
    const login = await setPassword.request("/api/v1/auth/login", {
      method: "POST",
      body: { email: setPasswordEmail, password: "MotDePasse123!" },
    });
    expect(login.status).toBe(200);
    const me = await setPassword.request("/api/v1/me", {
      authorization: `Bearer ${authTokensSchema.parse(login.body).accessToken}`,
    });
    expect(meResponseSchema.parse(me.body).hasPassword).toBe(true);
  });

  // Doit rester en dernier : ce test supprime le compte Google de `created`.
  it("supprime un compte Google sans mot de passe", async () => {
    const target = await oauthCodeOf(created);
    const exchange = await created.request("/api/v1/auth/oauth/exchange", {
      method: "POST",
      body: { code: target.searchParams.get("oauthCode") ?? "" },
    });
    expect(exchange.status).toBe(200);
    const tokens = authTokensSchema.parse(exchange.body);
    const authorization = `Bearer ${tokens.accessToken}`;

    const deletion = await created.request("/api/v1/me", {
      method: "DELETE",
      authorization,
      body: { confirmation: "DELETE" },
    });
    expect(deletion.status).toBe(204);

    // La session est révoquée et le compte est sorti des lectures (RF-06).
    expect((await created.request("/api/v1/me", { authorization })).status).toBe(401);
  });
});
