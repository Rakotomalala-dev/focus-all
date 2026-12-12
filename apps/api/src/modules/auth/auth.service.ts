import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import {
  connectionListResponseSchema,
  deleteAccountSchema,
  loginInputSchema,
  logoutInputSchema,
  meResponseSchema,
  mfaLoginSchema,
  oauthExchangeInputSchema,
  passwordChangeSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  profileUpdateSchema,
  refreshInputSchema,
  registerInputSchema,
  sessionListResponseSchema,
  switchWorkspaceInputSchema,
  type AuthTokens,
  type ConnectionListResponse,
  type LoginResult,
  type MeResponse,
  type SessionListResponse,
} from "@focus/contracts";
import { APP_ENV } from "../../config/app-config.module";
import type { Env } from "../../config/env.schema";
import { DomainError } from "../../common/domain-error";
import { uuidV7 } from "../../common/uuid-v7";
import { describeIssues } from "../../common/zod-issues";
import { PrismaService } from "../../database/prisma.service";
import type { AuthContext } from "./auth-context";
import { MAILER, type Mailer } from "./mailer";
import {
  GOOGLE_OAUTH_CLIENT,
  type GoogleOAuthClient,
  type GoogleProfile,
} from "./google-oauth.client";
import { MfaService } from "./mfa.service";
import { PasswordHasher } from "./password-hasher";
import type { SessionMeta } from "./session-meta";

// `15m`/`30d` → secondes. Le format est validé par `env.schema` au démarrage,
// donc une valeur illisible ici est un bug de configuration, pas une entrée
// utilisateur.
function durationToSeconds(value: string): number {
  const match = /^(\d+)([smhd])$/.exec(value);
  if (match === null) {
    throw new Error("Durée JWT invalide");
  }
  const amount = Number(match[1]);
  const unit = match[2];
  const factor = unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86_400;
  return amount * factor;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

// Verrouillage progressif (RF-01) : 5 échecs → 1 min, 10 → 5 min, 15+ → 15 min.
const LOCK_DELAYS_SECONDS = [60, 300, 900] as const;
const MAX_FAILURES_BEFORE_LOCK = 5;
const RESET_TOKEN_TTL_MINUTES = 30;
// Le défi MFA ne vaut que le temps de saisir un code : ni session, ni jeton
// d'accès n'existent avant sa validation.
const MFA_CHALLENGE_TTL = "5m";

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(PasswordHasher) private readonly passwords: PasswordHasher,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(MfaService) private readonly mfa: MfaService,
    @Inject(APP_ENV) private readonly env: Env,
    @Inject(GOOGLE_OAUTH_CLIENT) private readonly google: GoogleOAuthClient,
  ) {}

  private accessTtlSeconds(): number {
    return durationToSeconds(this.env.JWT_ACCESS_TTL);
  }

  private refreshTtlMs(): number {
    return durationToSeconds(this.env.JWT_REFRESH_TTL) * 1000;
  }

  // Le workspace du jeton est le workspace personnel créé à l'inscription
  // (RF-01) ; il vient de la base, jamais du client (N-3).
  private async personalWorkspaceId(userId: string): Promise<string> {
    const membership = await this.prisma.workspaceMember.findFirst({
      where: { userId, workspace: { isPersonal: true } },
      orderBy: { joinedAt: "asc" },
      select: { workspaceId: true },
    });
    if (membership === null) {
      throw new DomainError("auth.no_workspace");
    }
    return membership.workspaceId;
  }

  private async issueTokens(
    userId: string,
    workspaceId: string,
    meta: SessionMeta,
    existingFamilyId?: string,
    replacedSessionId?: string,
  ): Promise<AuthTokens> {
    const refreshToken = randomBytes(32).toString("base64url");
    const sessionId = uuidV7();

    const session = await this.prisma.session.create({
      data: {
        id: sessionId,
        userId,
        refreshTokenHash: sha256(refreshToken),
        familyId: existingFamilyId ?? uuidV7(),
        expiresAt: new Date(Date.now() + this.refreshTtlMs()),
        ...(meta.platform === undefined ? {} : { platform: meta.platform }),
        ...(meta.deviceName === undefined ? {} : { deviceName: meta.deviceName }),
        ...(meta.userAgent === undefined ? {} : { userAgent: meta.userAgent.slice(0, 512) }),
        ...(meta.ip === undefined ? {} : { ip: meta.ip }),
      },
    });

    if (replacedSessionId !== undefined) {
      await this.prisma.session.update({
        where: { id: replacedSessionId },
        data: { replacedById: session.id },
      });
    }

    const accessToken = await this.jwt.signAsync(
      // `sid` permet de révoquer « toutes les autres sessions » sans toucher à
      // celle qui effectue le changement de mot de passe (RF-70).
      { workspaceId, sid: sessionId },
      { subject: userId, expiresIn: this.env.JWT_ACCESS_TTL },
    );

    return {
      tokenType: "Bearer",
      accessToken,
      refreshToken,
      expiresIn: this.accessTtlSeconds(),
    };
  }

  // RF-80 : sans bascule, une invitation acceptée resterait invisible — le
  // jeton resterait sur l'espace personnel. L'adhésion est relue en base : le
  // client ne peut pas choisir un espace où il n'est pas membre.
  async switchWorkspace(
    auth: AuthContext,
    rawBody: unknown,
    meta: SessionMeta = {},
  ): Promise<AuthTokens> {
    const parsed = switchWorkspaceInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: parsed.data.workspaceId, userId: auth.userId },
      },
      select: { workspaceId: true },
    });
    if (membership === null) {
      throw new DomainError("workspace.not_found");
    }
    return this.issueTokens(auth.userId, membership.workspaceId, meta);
  }

  async register(rawBody: unknown, meta: SessionMeta = {}): Promise<AuthTokens> {
    const parsed = registerInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const { email, password } = parsed.data;
    const displayName = parsed.data.displayName ?? email.split("@")[0] ?? "Focus";
    const passwordHash = await this.passwords.hash(password);

    const userId = uuidV7();
    const workspaceId = uuidV7();

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.create({
          data: {
            id: userId,
            email,
            passwordHash,
            displayName,
            ...(parsed.data.timezone === undefined ? {} : { timezone: parsed.data.timezone }),
          },
        });
        await tx.workspace.create({
          data: {
            id: workspaceId,
            name: `Espace de ${displayName}`,
            ownerId: userId,
            isPersonal: true,
          },
        });
        await tx.workspaceMember.create({
          data: { workspaceId, userId, role: "OWNER" },
        });
      }, { maxWait: 10_000, timeout: 20_000 });
    } catch (error) {
      // L'unicité est portée par la base (`citext`) : la vérifier puis insérer
      // laisserait une course entre deux inscriptions simultanées.
      if (isUniqueViolation(error)) {
        throw new DomainError("auth.email_taken");
      }
      throw error;
    }

    return this.issueTokens(userId, workspaceId, meta);
  }

  private async lockedRetrySeconds(email: string): Promise<number | null> {
    const attempt = await this.prisma.loginAttempt.findUnique({ where: { email } });
    if (attempt?.lockedUntil === null || attempt?.lockedUntil === undefined) {
      return null;
    }
    const remaining = attempt.lockedUntil.getTime() - Date.now();
    return remaining > 0 ? Math.ceil(remaining / 1000) : null;
  }

  // Enregistre un échec et applique le palier suivant. Une fois le palier
  // atteint, l'erreur 429 porte le délai restant, jamais un texte libre.
  private async recordFailure(email: string): Promise<number | null> {
    const previous = await this.prisma.loginAttempt.findUnique({ where: { email } });
    const failedCount = (previous?.failedCount ?? 0) + 1;
    const reachedLock = failedCount % MAX_FAILURES_BEFORE_LOCK === 0;
    const lockLevel = reachedLock
      ? Math.min((previous?.lockLevel ?? 0) + 1, LOCK_DELAYS_SECONDS.length)
      : (previous?.lockLevel ?? 0);
    const delaySeconds = reachedLock
      ? (LOCK_DELAYS_SECONDS[Math.min(lockLevel - 1, LOCK_DELAYS_SECONDS.length - 1)] ?? 60)
      : null;
    const lockedUntil =
      delaySeconds === null ? null : new Date(Date.now() + delaySeconds * 1000);

    await this.prisma.loginAttempt.upsert({
      where: { email },
      create: {
        email,
        failedCount,
        lockLevel,
        ...(lockedUntil === null ? {} : { lockedUntil }),
      },
      update: {
        failedCount,
        lockLevel,
        lockedUntil,
        lastFailedAt: new Date(),
      },
    });

    return delaySeconds;
  }

  async login(rawBody: unknown, meta: SessionMeta = {}): Promise<LoginResult> {
    const parsed = loginInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const { email } = parsed.data;
    const retryAfter = await this.lockedRetrySeconds(email);
    if (retryAfter !== null) {
      throw new DomainError("auth.too_many_attempts", { retryAfterSeconds: retryAfter });
    }

    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: { id: true, passwordHash: true, mfaEnabledAt: true },
    });

    // Même refus pour un e-mail inconnu et un mot de passe faux : aucun
    // oracle d'existence de compte (RF-02/RF-03).
    // Un compte créé par Google n'a pas de mot de passe : il ne peut pas
    // servir d'oracle, le refus est le même qu'un mot de passe faux.
    if (
      user === null ||
      user.passwordHash === null ||
      !(await this.passwords.verify(user.passwordHash, parsed.data.password))
    ) {
      const delay = await this.recordFailure(email);
      if (delay !== null) {
        throw new DomainError("auth.too_many_attempts", { retryAfterSeconds: delay });
      }
      throw new DomainError("auth.invalid_credentials");
    }

    await this.prisma.loginAttempt.deleteMany({ where: { email } });

    // RF-70 : quand la MFA est active, le mot de passe seul ne délivre rien.
    if (user.mfaEnabledAt !== null) {
      const challengeToken = await this.jwt.signAsync(
        { purpose: "mfa" },
        { subject: user.id, expiresIn: MFA_CHALLENGE_TTL },
      );
      return { mfaRequired: true, challengeToken };
    }

    return this.issueTokens(
      user.id,
      await this.personalWorkspaceId(user.id),
      {
        ...meta,
        ...(parsed.data.deviceName === undefined ? {} : { deviceName: parsed.data.deviceName }),
      },
    );
  }

  // RF-05 : redirection vers Google. Le `state` est signé par l'API et expire
  // en dix minutes ; il empêche un retour forgé depuis un autre site.
  async googleAuthorizationUrl(): Promise<{ url: string; statusCode: number }> {
    const state = await this.jwt.signAsync({ purpose: "oauth_state" }, { expiresIn: "10m" });
    return { url: this.google.authorizationUrl(state), statusCode: 302 };
  }

  private appRedirect(): URL {
    const target =
      this.env.OAUTH_APP_REDIRECT ??
      `${this.env.APP_PUBLIC_URL.replace(/\/+$/, "")}/login`;
    return new URL(target);
  }

  // Le code Google ne sort jamais de l'API : le navigateur repart vers
  // l'application avec un jeton d'échange signé, valable deux minutes.
  async completeGoogleLogin(
    code: string | undefined,
    state: string | undefined,
  ): Promise<{ url: string; statusCode: number }> {
    const target = this.appRedirect();
    try {
      if (code === undefined || code === "" || state === undefined) {
        throw new DomainError("auth.oauth_failed");
      }
      const payload = await this.jwt.verifyAsync<{ readonly purpose?: string }>(state);
      if (payload.purpose !== "oauth_state") {
        throw new DomainError("auth.oauth_state_invalid");
      }
      const profile = await this.google.exchange(code);
      const userId = await this.linkGoogleAccount(profile);
      const oauthCode = await this.jwt.signAsync(
        { purpose: "oauth_exchange" },
        { subject: userId, expiresIn: "2m" },
      );
      target.searchParams.set("oauthCode", oauthCode);
    } catch (error) {
      target.searchParams.set(
        "oauthError",
        error instanceof DomainError ? error.messageKey : "auth.oauth_failed",
      );
    }
    return { url: target.toString(), statusCode: 302 };
  }

  /** Troisième étape : le jeton d'échange devient une session, ou un défi MFA. */
  async exchangeOAuthCode(rawBody: unknown, meta: SessionMeta = {}): Promise<LoginResult> {
    const parsed = oauthExchangeInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    let payload: { readonly purpose?: string; readonly sub?: string };
    try {
      payload = await this.jwt.verifyAsync<{ readonly purpose?: string; readonly sub?: string }>(
        parsed.data.code,
      );
    } catch {
      throw new DomainError("auth.invalid_token");
    }
    if (payload.purpose !== "oauth_exchange" || payload.sub === undefined) {
      throw new DomainError("auth.invalid_token");
    }

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: { id: true, mfaEnabledAt: true },
    });
    if (user === null) {
      throw new DomainError("auth.invalid_token");
    }

    // RF-70 : la MFA reste obligatoire quel que soit le moyen de connexion.
    if (user.mfaEnabledAt !== null) {
      const challengeToken = await this.jwt.signAsync(
        { purpose: "mfa" },
        { subject: user.id, expiresIn: MFA_CHALLENGE_TTL },
      );
      return { mfaRequired: true, challengeToken };
    }

    return this.issueTokens(user.id, await this.personalWorkspaceId(user.id), meta);
  }

  // Liaison comptable RF-05 : identité stable d'abord, e-mail vérifié ensuite,
  // création sinon. Un compte supprimé n'est jamais ressuscité.
  private async linkGoogleAccount(profile: GoogleProfile): Promise<string> {
    const link = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: "GOOGLE",
          providerAccountId: profile.subject,
        },
      },
      select: { userId: true, user: { select: { deletedAt: true } } },
    });
    if (link !== null) {
      if (link.user.deletedAt !== null) {
        throw new DomainError("auth.invalid_credentials");
      }
      return link.userId;
    }

    const existing = await this.prisma.user.findFirst({
      where: { email: profile.email },
      select: { id: true, deletedAt: true, emailVerifiedAt: true },
    });
    if (existing !== null) {
      if (existing.deletedAt !== null) {
        throw new DomainError("auth.invalid_credentials");
      }
      try {
        await this.prisma.$transaction([
          this.prisma.oAuthAccount.create({
            data: {
              id: uuidV7(),
              provider: "GOOGLE",
              providerAccountId: profile.subject,
              userId: existing.id,
            },
          }),
          this.prisma.user.update({
            where: { id: existing.id },
            data: { emailVerifiedAt: existing.emailVerifiedAt ?? new Date() },
          }),
        ]);
      } catch (error) {
        // Deux retours simultanés : la contrainte unique tranche, le compte
        // reste le même.
        if (!isUniqueViolation(error)) throw error;
      }
      return existing.id;
    }

    const userId = uuidV7();
    const workspaceId = uuidV7();
    const displayName = profile.displayName ?? profile.email.split("@")[0] ?? "Focus";

    try {
      await this.prisma.$transaction(
        async (tx) => {
          await tx.user.create({
            data: {
              id: userId,
              email: profile.email,
              displayName,
              emailVerifiedAt: new Date(),
              ...(profile.avatarUrl === null ? {} : { avatarUrl: profile.avatarUrl }),
              oauthAccounts: {
                create: {
                  id: uuidV7(),
                  provider: "GOOGLE",
                  providerAccountId: profile.subject,
                },
              },
            },
          });
          await tx.workspace.create({
            data: {
              id: workspaceId,
              name: `Espace de ${displayName}`,
              ownerId: userId,
              isPersonal: true,
            },
          });
          await tx.workspaceMember.create({
            data: { workspaceId, userId, role: "OWNER" },
          });
        },
        { maxWait: 10_000, timeout: 20_000 },
      );
    } catch (error) {
      // Création concurrente sur le même e-mail : la seconde passe retrouve le
      // compte par son e-mail plutôt que d'échouer.
      if (isUniqueViolation(error)) return this.linkGoogleAccount(profile);
      throw error;
    }

    return userId;
  }

  /** Second étape de connexion : le défi porte l'identité, jamais le client. */
  async mfaLogin(rawBody: unknown, meta: SessionMeta = {}): Promise<AuthTokens> {
    const parsed = mfaLoginSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    let payload: { readonly purpose?: string; readonly sub?: string };
    try {
      payload = await this.jwt.verifyAsync<{ purpose?: string; sub?: string }>(
        parsed.data.challengeToken,
      );
    } catch {
      throw new DomainError("mfa.invalid_challenge");
    }

    // Un jeton d'accès ordinaire n'a pas `purpose: "mfa"` : il ne peut pas
    // servir de défi, même signé par le serveur.
    if (payload.purpose !== "mfa" || payload.sub === undefined) {
      throw new DomainError("mfa.invalid_challenge");
    }

    if (!(await this.mfa.verifyCode(payload.sub, parsed.data.code))) {
      throw new DomainError("mfa.invalid_code");
    }

    return this.issueTokens(
      payload.sub,
      await this.personalWorkspaceId(payload.sub),
      meta,
    );
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async refresh(rawBody: unknown, meta: SessionMeta = {}): Promise<AuthTokens> {
    const parsed = refreshInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: sha256(parsed.data.refreshToken) },
      select: {
        id: true,
        userId: true,
        familyId: true,
        expiresAt: true,
        revokedAt: true,
        platform: true,
        deviceName: true,
        userAgent: true,
        ip: true,
        user: { select: { deletedAt: true } },
      },
    });

    if (session === null) {
      throw new DomainError("auth.invalid_refresh");
    }
    // Un token déjà consommé est le signe d'un vol : toute la famille tombe
    // (doc 03 §6.2) et l'événement est journalisé sans donnée personnelle.
    if (session.revokedAt !== null) {
      this.logger.warn(
        `Réutilisation de refresh token : userId=${session.userId} familyId=${session.familyId}`,
      );
      await this.revokeFamily(session.familyId);
      throw new DomainError("auth.session_revoked");
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      throw new DomainError("auth.session_expired");
    }
    if (session.user.deletedAt !== null) {
      await this.revokeFamily(session.familyId);
      throw new DomainError("auth.session_revoked");
    }

    // Rotation conditionnelle : deux refresh simultanés ne peuvent pas créer
    // deux successeurs, le second révoque la famille.
    const revoked = await this.prisma.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date(), lastUsedAt: new Date() },
    });
    if (revoked.count === 0) {
      await this.revokeFamily(session.familyId);
      throw new DomainError("auth.session_revoked");
    }

    const platform = meta.platform ?? session.platform;
    const deviceName = meta.deviceName ?? session.deviceName;
    const userAgent = meta.userAgent ?? session.userAgent;
    const ip = meta.ip ?? session.ip;

    return this.issueTokens(
      session.userId,
      await this.personalWorkspaceId(session.userId),
      {
        ...(platform === null || platform === undefined ? {} : { platform }),
        ...(deviceName === null || deviceName === undefined ? {} : { deviceName }),
        ...(userAgent === null || userAgent === undefined ? {} : { userAgent }),
        ...(ip === null || ip === undefined ? {} : { ip }),
      },
      session.familyId,
      session.id,
    );
  }

  async logout(auth: AuthContext, rawBody: unknown): Promise<void> {
    const parsed = logoutInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    await this.prisma.session.updateMany({
      where: {
        userId: auth.userId,
        refreshTokenHash: sha256(parsed.data.refreshToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date(), lastUsedAt: new Date() },
    });
  }

  private async loadMe(userId: string): Promise<MeResponse> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        timezone: true,
        locale: true,
        weekStartsOn: true,
        timeFormat: true,
        theme: true,
        quickAddParsingEnabled: true,
        telemetryEnabled: true,
        passwordHash: true,
        memberships: {
          select: {
            role: true,
            workspace: { select: { id: true, name: true, isPersonal: true } },
          },
        },
      },
    });

    if (user === null) {
      throw new DomainError("auth.invalid_token");
    }

    return meResponseSchema.parse({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      timezone: user.timezone,
      locale: user.locale,
      weekStartsOn: user.weekStartsOn,
      timeFormat: user.timeFormat,
      theme: user.theme,
      quickAddParsingEnabled: user.quickAddParsingEnabled,
      telemetryEnabled: user.telemetryEnabled,
      hasPassword: user.passwordHash !== null,
      workspaces: user.memberships.map((membership) => ({
        id: membership.workspace.id,
        name: membership.workspace.name,
        isPersonal: membership.workspace.isPersonal,
        role: membership.role,
      })),
    });
  }

  async me(auth: AuthContext): Promise<MeResponse> {
    return this.loadMe(auth.userId);
  }

  // Utilisé par l'export asynchrone (RF-71), qui n'a pas de contexte de
  // workspace : le snapshot ne contient que l'identité et les espaces.
  async meForUser(userId: string): Promise<MeResponse> {
    return this.loadMe(userId);
  }

  async updateProfile(auth: AuthContext, rawBody: unknown): Promise<MeResponse> {
    const parsed = profileUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    // `exactOptionalPropertyTypes` interdit de transmettre une clé à
    // `undefined` : seuls les champs réellement fournis sont écrits.
    const data = {
      ...(parsed.data.displayName === undefined ? {} : { displayName: parsed.data.displayName }),
      ...(parsed.data.avatarUrl === undefined ? {} : { avatarUrl: parsed.data.avatarUrl }),
      ...(parsed.data.timezone === undefined ? {} : { timezone: parsed.data.timezone }),
      ...(parsed.data.locale === undefined ? {} : { locale: parsed.data.locale }),
      ...(parsed.data.weekStartsOn === undefined ? {} : { weekStartsOn: parsed.data.weekStartsOn }),
      ...(parsed.data.timeFormat === undefined ? {} : { timeFormat: parsed.data.timeFormat }),
      ...(parsed.data.theme === undefined ? {} : { theme: parsed.data.theme }),
      ...(parsed.data.quickAddParsingEnabled === undefined
        ? {}
        : { quickAddParsingEnabled: parsed.data.quickAddParsingEnabled }),
      ...(parsed.data.telemetryEnabled === undefined
        ? {}
        : { telemetryEnabled: parsed.data.telemetryEnabled }),
    };
    const updated = await this.prisma.user.updateMany({
      where: { id: auth.userId, deletedAt: null },
      data,
    });
    if (updated.count === 0) {
      throw new DomainError("auth.invalid_token");
    }

    return this.loadMe(auth.userId);
  }

  async changePassword(auth: AuthContext, rawBody: unknown): Promise<void> {
    const parsed = passwordChangeSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const user = await this.prisma.user.findFirst({
      where: { id: auth.userId, deletedAt: null },
      select: { passwordHash: true },
    });
    if (user === null) {
      throw new DomainError("auth.invalid_token");
    }
    // RF-05 : un compte Google n'a pas de mot de passe courant, il en définit
    // un directement. Un compte classique doit prouver l'ancien.
    if (
      user.passwordHash !== null &&
      (parsed.data.currentPassword === undefined ||
        !(await this.passwords.verify(user.passwordHash, parsed.data.currentPassword)))
    ) {
      throw new DomainError("auth.current_password_invalid");
    }

    const passwordHash = await this.passwords.hash(parsed.data.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: auth.userId }, data: { passwordHash } }),
      this.prisma.session.updateMany({
        where: {
          userId: auth.userId,
          revokedAt: null,
          ...(auth.sessionId === undefined ? {} : { id: { not: auth.sessionId } }),
        },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  // Réponse toujours `202` : l'existence du compte n'est jamais révélée, et un
  // échec d'envoi ne doit pas se distinguer d'un succès.
  async requestPasswordReset(rawBody: unknown): Promise<void> {
    const parsed = passwordResetRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const user = await this.prisma.user.findFirst({
      where: { email: parsed.data.email, deletedAt: null },
      select: { id: true, email: true },
    });
    if (user === null) {
      return;
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000);
    const link = `${this.env.APP_PUBLIC_URL.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      this.prisma.passwordResetToken.create({
        data: {
          id: uuidV7(),
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt,
        },
      }),
    ]);

    try {
      await this.mailer.sendPasswordReset({
        to: user.email,
        link,
        expiresMinutes: RESET_TOKEN_TTL_MINUTES,
      });
    } catch (error) {
      this.logger.error(
        `Envoi du lien de réinitialisation impossible (userId=${user.id})`,
        error instanceof Error ? error.message : undefined,
      );
    }
  }

  async confirmPasswordReset(rawBody: unknown): Promise<void> {
    const parsed = passwordResetConfirmSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const now = new Date();
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(parsed.data.token) },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        user: { select: { deletedAt: true } },
      },
    });

    if (
      record === null ||
      record.usedAt !== null ||
      record.expiresAt.getTime() <= now.getTime() ||
      record.user.deletedAt !== null
    ) {
      throw new DomainError("auth.invalid_reset_token");
    }

    const passwordHash = await this.passwords.hash(parsed.data.password);
    await this.prisma.$transaction(async (tx) => {
      // Consommation conditionnelle : deux confirmations simultanées ne
      // peuvent pas réutiliser le même jeton.
      const consumed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count === 0) {
        throw new DomainError("auth.invalid_reset_token");
      }

      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.passwordResetToken.deleteMany({
        where: { userId: record.userId, id: { not: record.id } },
      });
    });
  }

  async deleteAccount(auth: AuthContext, rawBody: unknown): Promise<void> {
    const parsed = deleteAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const user = await this.prisma.user.findFirst({
      where: { id: auth.userId, deletedAt: null },
      select: { passwordHash: true, email: true },
    });
    if (user === null) {
      throw new DomainError("auth.invalid_token");
    }
    // RF-06 : confirmation forte. Un compte avec mot de passe doit le fournir ;
    // un compte Google n'en a pas, la phrase DELETE et la session suffisent.
    if (user.passwordHash !== null) {
      if (
        parsed.data.password === undefined ||
        !(await this.passwords.verify(user.passwordHash, parsed.data.password))
      ) {
        throw new DomainError("auth.current_password_invalid");
      }
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: auth.userId },
        data: { deletedAt: now, deletionRequestedAt: now },
      }),
      this.prisma.session.updateMany({
        where: { userId: auth.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.passwordResetToken.deleteMany({ where: { userId: auth.userId } }),
    ]);

    try {
      await this.mailer.sendAccountDeleted({ to: user.email });
    } catch (error) {
      this.logger.error(
        `Confirmation de suppression impossible (userId=${auth.userId})`,
        error instanceof Error ? error.message : undefined,
      );
    }
  }

  async listSessions(auth: AuthContext): Promise<SessionListResponse> {
    const now = new Date();
    const sessions = await this.prisma.session.findMany({
      where: { userId: auth.userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { lastUsedAt: "desc" },
    });

    return sessionListResponseSchema.parse({
      items: sessions.map((session) => ({
        id: session.id,
        current: session.id === auth.sessionId,
        platform: session.platform,
        deviceName: session.deviceName,
        createdAt: session.createdAt.toISOString(),
        lastUsedAt: session.lastUsedAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      })),
    });
  }

  // Une ligne par famille : la rotation crée une session technique à chaque
  // refresh, elle ne doit pas apparaître comme un nouvel appareil.
  async listConnections(auth: AuthContext): Promise<ConnectionListResponse> {
    const rows = await this.prisma.session.findMany({
      where: { userId: auth.userId },
      orderBy: { lastUsedAt: "desc" },
      take: 100,
    });

    const byFamily = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      if (!byFamily.has(row.familyId)) {
        byFamily.set(row.familyId, row);
      }
    }

    const now = Date.now();
    const items = [...byFamily.values()]
      .sort((a, b) => b.lastUsedAt.getTime() - a.lastUsedAt.getTime())
      .map((session) => ({
        id: session.id,
        current: session.id === auth.sessionId,
        platform: session.platform,
        deviceName: session.deviceName,
        createdAt: session.createdAt.toISOString(),
        lastUsedAt: session.lastUsedAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        active: session.revokedAt === null && session.expiresAt.getTime() > now,
        revokedAt: session.revokedAt?.toISOString() ?? null,
      }));

    return connectionListResponseSchema.parse({ items });
  }

  async revokeSession(auth: AuthContext, sessionId: string): Promise<void> {
    const revoked = await this.prisma.session.updateMany({
      where: { id: sessionId, userId: auth.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count === 0) {
      throw new DomainError("auth.session_not_found");
    }
  }

  // Révoque toutes les sessions, y compris celle qui appelle : le client doit
  // se reconnecter (comportement explicite de « tout déconnecter »).
  async revokeAllSessions(auth: AuthContext): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId: auth.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
