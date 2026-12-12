import {
  authTokensSchema,
  exportJobSchema,
  loginResultSchema,
  mfaEnrollResponseSchema,
  mfaLoginSchema,
  mfaStatusSchema,
  oauthExchangeInputSchema,
  mfaVerifyResponseSchema,
  mfaVerifySchema,
  connectionListResponseSchema,
  loginInputSchema,
  meResponseSchema,
  passwordChangeSchema,
  passwordResetConfirmSchema,
  profileUpdateSchema,
  registerInputSchema,
  sessionListResponseSchema,
  switchWorkspaceInputSchema,
  telemetryEventSchema,
  type AuthTokens,
  type ConnectionListResponse,
  type DeleteAccount,
  type ExportJob,
  type LoginInput,
  type LoginResult,
  type MeResponse,
  type MfaEnrollResponse,
  type MfaLogin,
  type MfaStatus,
  type MfaVerifyResponse,
  type PasswordChange,
  type ProfileUpdate,
  type RegisterInput,
  type SessionListResponse,
  type SwitchWorkspaceInput,
  type TelemetryEvent,
} from "@focus/contracts";
import type { HttpClient } from "../http/client";

// 202/204 ne portent pas de corps : le schéma vide garde `send()` homogène et
// évite un second chemin non validé dans le client HTTP.
const NO_CONTENT = { parse: (): void => undefined };

export type AuthApi = {
  readonly login: (input: LoginInput) => Promise<LoginResult>;
  readonly mfaLogin: (input: MfaLogin) => Promise<AuthTokens>;
  readonly mfaStatus: () => Promise<MfaStatus>;
  readonly mfaEnroll: () => Promise<MfaEnrollResponse>;
  readonly mfaVerify: (code: string) => Promise<MfaVerifyResponse>;
  readonly mfaDisable: (code: string) => Promise<void>;
  readonly register: (input: RegisterInput) => Promise<AuthTokens>;
  // RF-05 : le code reçu par redirection devient une session (ou un défi MFA).
  readonly exchangeOAuth: (code: string) => Promise<LoginResult>;
  readonly refresh: (refreshToken: string) => Promise<AuthTokens>;
  readonly logout: (refreshToken: string) => Promise<void>;
  // RF-80 : nouveau jeton pour un espace partagé.
  readonly switchWorkspace: (input: SwitchWorkspaceInput) => Promise<AuthTokens>;
  readonly me: () => Promise<MeResponse>;
  readonly updateProfile: (input: ProfileUpdate) => Promise<MeResponse>;
  readonly sessions: () => Promise<SessionListResponse>;
  readonly connections: () => Promise<ConnectionListResponse>;
  readonly revokeSession: (id: string) => Promise<void>;
  readonly revokeAllSessions: () => Promise<void>;
  readonly changePassword: (input: PasswordChange) => Promise<void>;
  readonly requestPasswordReset: (email: string) => Promise<void>;
  readonly confirmPasswordReset: (token: string, password: string) => Promise<void>;
  readonly deleteAccount: (input: DeleteAccount) => Promise<void>;
  // RF-71 : l'export est un job asynchrone, le lien arrive au statut READY.
  readonly requestExport: () => Promise<ExportJob>;
  readonly exportJob: (id: string) => Promise<ExportJob>;
  // RF-72 : sans consentement, le serveur ignore l'événement (204).
  readonly telemetry: (event: TelemetryEvent) => Promise<void>;
};

// `publicHttp` ne porte aucun jeton (login/register/refresh/reset), et
// `authenticatedHttp` ajoute l'en-tête et rafraîchit sur 401.
export function createAuthApi(
  publicHttp: HttpClient,
  authenticatedHttp: HttpClient,
): AuthApi {
  return {
    login: (input) =>
      publicHttp.post("/auth/login", loginInputSchema.parse(input), loginResultSchema),

    mfaLogin: (input) =>
      publicHttp.post("/auth/mfa/login", mfaLoginSchema.parse(input), authTokensSchema),

    mfaStatus: () => authenticatedHttp.get("/auth/mfa", mfaStatusSchema),

    mfaEnroll: () =>
      authenticatedHttp.post("/auth/mfa/enroll", {}, mfaEnrollResponseSchema),

    mfaVerify: (code) =>
      authenticatedHttp.post(
        "/auth/mfa/verify",
        mfaVerifySchema.parse({ code }),
        mfaVerifyResponseSchema,
      ),

    mfaDisable: (code) =>
      authenticatedHttp.delete("/auth/mfa", NO_CONTENT, undefined, { code }),

    register: (input) =>
      publicHttp.post("/auth/register", registerInputSchema.parse(input), authTokensSchema),

    exchangeOAuth: (code) =>
      publicHttp.post(
        "/auth/oauth/exchange",
        oauthExchangeInputSchema.parse({ code }),
        loginResultSchema,
      ),

    refresh: (refreshToken) =>
      publicHttp.post("/auth/refresh", { refreshToken }, authTokensSchema),

    logout: (refreshToken) =>
      authenticatedHttp.post("/auth/logout", { refreshToken }, NO_CONTENT),

    switchWorkspace: (input) =>
      authenticatedHttp.post(
        "/auth/workspaces/switch",
        switchWorkspaceInputSchema.parse(input),
        authTokensSchema,
      ),

    me: () => authenticatedHttp.get("/me", meResponseSchema),

    updateProfile: (input) =>
      authenticatedHttp.patch("/me", profileUpdateSchema.parse(input), meResponseSchema),

    sessions: () => authenticatedHttp.get("/auth/sessions", sessionListResponseSchema),

    connections: () =>
      authenticatedHttp.get("/auth/connections", connectionListResponseSchema),

    revokeSession: (id) =>
      authenticatedHttp.delete(`/auth/sessions/${id}`, NO_CONTENT),

    revokeAllSessions: () => authenticatedHttp.delete("/auth/sessions", NO_CONTENT),

    changePassword: (input) =>
      authenticatedHttp.post("/auth/password/change", passwordChangeSchema.parse(input), NO_CONTENT),

    requestPasswordReset: (email) =>
      publicHttp.post(
        "/auth/password-reset/request",
        { email },
        NO_CONTENT,
      ),

    confirmPasswordReset: (token, password) =>
      publicHttp.post(
        "/auth/password-reset/confirm",
        passwordResetConfirmSchema.parse({ token, password }),
        NO_CONTENT,
      ),

    deleteAccount: (input) =>
      authenticatedHttp.delete("/me", NO_CONTENT, undefined, input),

    requestExport: () =>
      authenticatedHttp.post("/me/export", {}, exportJobSchema),

    exportJob: (id) =>
      authenticatedHttp.get(`/me/export/${id}`, exportJobSchema),

    telemetry: (event) =>
      authenticatedHttp.post(
        "/telemetry/events",
        telemetryEventSchema.parse(event),
        NO_CONTENT,
      ),
  };
}
