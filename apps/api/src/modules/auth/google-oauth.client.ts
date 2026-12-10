import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";
import { APP_ENV } from "../../config/app-config.module";
import type { Env } from "../../config/env.schema";
import { DomainError } from "../../common/domain-error";

// RF-05 : le fournisseur Google est un port, injecté en test par un faux
// fournisseur pour qu'aucun test HTTP ne sorte sur le réseau.
export const GOOGLE_OAUTH_CLIENT = "GOOGLE_OAUTH_CLIENT";

export type GoogleProfile = {
  readonly subject: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly avatarUrl: string | null;
};

export type GoogleOAuthClient = {
  /** URL de consentement, avec un `state` opaque signé par l'API. */
  readonly authorizationUrl: (state: string) => string;
  /** Échange le code de retour contre le profil vérifié. */
  readonly exchange: (code: string) => Promise<GoogleProfile>;
};

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

const tokenResponseSchema = z.object({ access_token: z.string().min(1) });

// `email_verified` peut arriver en booléen ou en chaîne selon les comptes.
const userInfoSchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().email().max(254),
  email_verified: z.union([z.boolean(), z.literal("true"), z.literal("false")]),
  name: z.string().min(1).max(80).nullish(),
  picture: z.string().url().max(2048).nullish(),
});

@Injectable()
export class HttpGoogleOAuthClient implements GoogleOAuthClient {
  // Seules les trois variables Google sont lues : un test unitaire peut les
  // fournir sans construire tout l'environnement.
  constructor(
    @Inject(APP_ENV)
    private readonly env: Pick<
      Env,
      "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET" | "GOOGLE_REDIRECT_URI"
    >,
  ) {}

  private settings(): { clientId: string; clientSecret: string; redirectUri: string } {
    const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = this.env;
    if (
      GOOGLE_CLIENT_ID === undefined ||
      GOOGLE_CLIENT_SECRET === undefined ||
      GOOGLE_REDIRECT_URI === undefined
    ) {
      throw new DomainError("auth.oauth_not_configured");
    }
    return {
      clientId: GOOGLE_CLIENT_ID,
      clientSecret: GOOGLE_CLIENT_SECRET,
      redirectUri: GOOGLE_REDIRECT_URI,
    };
  }

  authorizationUrl(state: string): string {
    const { clientId, redirectUri } = this.settings();
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", state);
    // Un compte Google par navigateur ne se choisit pas silencieusement.
    url.searchParams.set("prompt", "select_account");
    return url.toString();
  }

  async exchange(code: string): Promise<GoogleProfile> {
    const { clientId, clientSecret, redirectUri } = this.settings();

    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const tokens = await this.request(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    const accessToken = tokenResponseSchema.safeParse(tokens);
    if (!accessToken.success) {
      throw new DomainError("auth.oauth_failed");
    }

    const info = await this.request(USERINFO_URL, {
      headers: { authorization: `Bearer ${accessToken.data.access_token}` },
    });
    const profile = userInfoSchema.safeParse(info);
    if (!profile.success) {
      throw new DomainError("auth.oauth_failed");
    }
    // RF-05 : jamais de liaison sur un e-mail que Google n'a pas vérifié.
    if (profile.data.email_verified === false || profile.data.email_verified === "false") {
      throw new DomainError("auth.oauth_email_unverified");
    }

    return {
      subject: profile.data.sub,
      email: profile.data.email.trim().toLowerCase(),
      displayName: profile.data.name ?? null,
      avatarUrl: profile.data.picture ?? null,
    };
  }

  // Un refus de Google devient un code stable, jamais une réponse brute
  // (aucun corps de fournisseur dans les logs ou dans l'erreur client).
  private async request(url: string, init: RequestInit): Promise<unknown> {
    try {
      const response = await fetch(url, init);
      if (!response.ok) {
        throw new DomainError("auth.oauth_failed");
      }
      return await response.json();
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw new DomainError("auth.oauth_failed");
    }
  }
}
