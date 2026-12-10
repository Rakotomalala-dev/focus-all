import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpGoogleOAuthClient } from "./google-oauth.client";

const settings = {
  GOOGLE_CLIENT_ID: "client-id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "client-secret",
  GOOGLE_REDIRECT_URI: "http://localhost:4000/api/v1/auth/oauth/google/callback",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("HttpGoogleOAuthClient (RF-05)", () => {
  it("construit l'URL de consentement avec le client et le state", () => {
    const client = new HttpGoogleOAuthClient(settings);

    const url = new URL(client.authorizationUrl("state-signe"));

    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe(settings.GOOGLE_CLIENT_ID);
    expect(url.searchParams.get("redirect_uri")).toBe(settings.GOOGLE_REDIRECT_URI);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("state")).toBe("state-signe");
  });

  it("échange le code puis lit le profil vérifié", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: "acces-google" }))
      .mockResolvedValueOnce(
        jsonResponse({
          sub: "google-sub",
          email: "Personne@Example.com",
          email_verified: true,
          name: "Personne",
          picture: "https://example.com/avatar.png",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const client = new HttpGoogleOAuthClient(settings);

    const profile = await client.exchange("code-google");

    expect(profile).toEqual({
      subject: "google-sub",
      email: "personne@example.com",
      displayName: "Personne",
      avatarUrl: "https://example.com/avatar.png",
    });
    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0] ?? [];
    expect(tokenUrl).toBe("https://oauth2.googleapis.com/token");
    expect(tokenInit?.method).toBe("POST");
    const body = tokenInit?.body instanceof URLSearchParams ? tokenInit.body : new URLSearchParams();
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("code-google");
    expect(body.get("redirect_uri")).toBe(settings.GOOGLE_REDIRECT_URI);
    const [userInfoUrl, userInfoInit] = fetchMock.mock.calls[1] ?? [];
    expect(userInfoUrl).toBe("https://openidconnect.googleapis.com/v1/userinfo");
    expect(userInfoInit?.headers).toEqual({ authorization: "Bearer acces-google" });
  });

  it("refuse un e-mail non vérifié par Google", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ access_token: "acces-google" }))
        .mockResolvedValueOnce(
          jsonResponse({ sub: "google-sub", email: "x@example.com", email_verified: false }),
        ),
    );
    const client = new HttpGoogleOAuthClient(settings);

    await expect(client.exchange("code-google")).rejects.toMatchObject({
      messageKey: "auth.oauth_email_unverified",
    });
  });

  it("traduit un refus de Google en erreur du domaine", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(jsonResponse({ error: "invalid_grant" }, 400)));
    const client = new HttpGoogleOAuthClient(settings);

    await expect(client.exchange("code-google")).rejects.toMatchObject({
      messageKey: "auth.oauth_failed",
    });
  });

  it("signale une configuration absente", () => {
    const client = new HttpGoogleOAuthClient({
      GOOGLE_CLIENT_ID: undefined,
      GOOGLE_CLIENT_SECRET: undefined,
      GOOGLE_REDIRECT_URI: undefined,
    });

    expect(() => client.authorizationUrl("state")).toThrowError();
  });
});
