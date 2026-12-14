import { JwtService } from "@nestjs/jwt";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../../src/app.module";
import { AccountPurgeService } from "../../src/modules/auth/account-purge.service";
import { TrashPurgeService, type TrashPurgeCounts } from "../../src/modules/tasks/trash-purge.service";
import { ExportService } from "../../src/modules/exports/export.service";
import {
  ATTACHMENT_STORAGE,
  type AttachmentStorage,
} from "../../src/modules/attachments/attachment.storage";
import {
  GOOGLE_OAUTH_CLIENT,
  type GoogleOAuthClient,
  type GoogleProfile,
} from "../../src/modules/auth/google-oauth.client";
import { NotificationsService } from "../../src/modules/notifications/notifications.service";
import { RealtimeService } from "../../src/modules/realtime/realtime.service";
import { StatsService } from "../../src/modules/stats/stats.service";
import {
  DATABASE_PROBE,
  type DatabaseProbe,
} from "../../src/modules/health/health.service";
import { APP_ENV } from "../../src/config/app-config.module";
import type { Env } from "../../src/config/env.schema";
import { HTTP_BODY_LIMIT_BYTES, applyHttpConfig } from "../../src/config/http";
import { loadRootEnv } from "../../src/config/load-env";
import { uuidV7 } from "../../src/common/uuid-v7";
import { MAILER, type Mailer } from "../../src/modules/auth/mailer";

// Support des tests d'intégration HTTP : une seule application démarrée avec le
// vrai bootstrap, un seul client de requêtes, des jetons signés par la
// configuration de l'application. Chaque fichier crée ses propres workspaces :
// les tests tournent en parallèle sur la même base sans se voir.
// Ce fichier est exclu du build (`tsconfig.build.json`).
const TEST_JWT_SECRET = "test-secret-0000000000000000000000000000";

export type HttpResult = {
  readonly status: number;
  readonly contentType: string | null;
  readonly headers: Headers;
  readonly body: unknown;
};

export type RequestOptions = {
  readonly method?: string;
  readonly authorization?: string;
  readonly headers?: Record<string, string>;
  // `body` est sérialisé en JSON ; `rawBody` part tel quel (cas du corps
  // volontairement invalide).
  readonly body?: unknown;
  readonly rawBody?: string;
  // `manual` empêche `fetch` de suivre une redirection (flux OAuth, RF-05).
  readonly redirect?: "follow" | "error" | "manual";
};

export type TokenClaims = {
  readonly userId: string;
  readonly workspaceId?: string;
  readonly expiresIn?: number;
  // Permet de forger un jeton avec un autre secret : le guard doit le refuser.
  readonly secret?: string;
};

export type TestWorkspace = {
  readonly userId: string;
  readonly workspaceId: string;
};

export type TestApi = {
  // Origine HTTP du serveur éphémère : les tests WebSocket en dérivent `ws://`.
  readonly baseUrl: string;
  readonly request: (path: string, options?: RequestOptions) => Promise<HttpResult>;
  readonly bearerToken: (claims: TokenClaims) => Promise<string>;
  // Crée un utilisateur + workspace personnel isolé et renvoie leurs ids.
  readonly createWorkspace: (label?: string) => Promise<TestWorkspace>;
  // RF-80 : ajoute un membre avec un rôle donné à un workspace existant.
  readonly addMember: (
    workspaceId: string,
    role: "ADMIN" | "MEMBER" | "VIEWER",
  ) => Promise<TestWorkspace>;
  // Supprime un compte créé par une inscription (cascade sur ses workspaces).
  readonly deleteAccount: (email: string) => Promise<void>;
  // Boîte mémoire : les tests de réinitialisation lisent le lien envoyé sans
  // dépendre d'un serveur SMTP.
  readonly mailbox: TestMailbox;
  // Traite la file d'exports sans attendre le timer de 30 s (RF-71).
  readonly processExports: () => Promise<number>;
  // Force la purge des comptes échus à la date donnée (RF-06).
  readonly purgeAccounts: (now: Date) => Promise<number>;
  // Force la purge de la corbeille d'un workspace à la date donnée (RF-29).
  readonly purgeTrash: (workspaceId: string, now: Date) => Promise<TrashPurgeCounts>;
  // Force l'envoi des résumés à un instant donné (RF-45/RF-52).
  readonly stats: StatsService;
  // Registre temps réel : les tests WebSocket vérifient l'abonnement (RF-80).
  readonly realtime: RealtimeService;
  // Écrit une notification comme le ferait un producteur serveur (RF-53).
  readonly notifications: NotificationsService;
  // Permet de vérifier qu'un fichier a bien été supprimé du stockage (RF-21).
  readonly attachmentStorage: AttachmentStorage;
  readonly close: () => Promise<void>;
};

export type TestMailbox = Mailer & {
  readonly passwordResets: { to: string; link: string; expiresMinutes: number }[];
  readonly deletions: { to: string }[];
  readonly dailySummaries: {
    to: string;
    date: string;
    tasksDue: number;
    estimateMinutes: number;
  }[];
  readonly weeklyReviews: {
    to: string;
    weekStart: string;
    weekEnd: string;
    completedTasks: number;
    postponedReminders: number;
    trackedSeconds: number;
  }[];
  readonly workspaceInvitations: {
    to: string;
    workspaceName: string;
    inviterName: string;
    role: string;
    token: string;
    expiresDays: number;
  }[];
  readonly lastPasswordReset: () => { to: string; link: string } | undefined;
  readonly lastWorkspaceInvitation: () =>
    | { to: string; token: string; role: string }
    | undefined;
};

function createTestMailbox(): TestMailbox {
  const passwordResets: { to: string; link: string; expiresMinutes: number }[] = [];
  const deletions: { to: string }[] = [];
  const dailySummaries: {
    to: string;
    date: string;
    tasksDue: number;
    estimateMinutes: number;
  }[] = [];
  const weeklyReviews: {
    to: string;
    weekStart: string;
    weekEnd: string;
    completedTasks: number;
    postponedReminders: number;
    trackedSeconds: number;
  }[] = [];
  const workspaceInvitations: {
    to: string;
    workspaceName: string;
    inviterName: string;
    role: string;
    token: string;
    expiresDays: number;
  }[] = [];

  return {
    passwordResets,
    deletions,
    dailySummaries,
    weeklyReviews,
    workspaceInvitations,
    lastPasswordReset: () => passwordResets[passwordResets.length - 1],
    lastWorkspaceInvitation: () => workspaceInvitations[workspaceInvitations.length - 1],
    sendWorkspaceInvitation: async (input) => {
      workspaceInvitations.push(input);
    },
    sendPasswordReset: async (input) => {
      passwordResets.push(input);
    },
    sendAccountDeleted: async (input) => {
      deletions.push(input);
    },
    sendDailySummary: async (input) => {
      dailySummaries.push(input);
    },
    sendWeeklyReview: async (input) => {
      weeklyReviews.push(input);
    },
  };
}

// Une base distante (Neon) refuse ou coupe les connexions au-delà de son quota.
// Le harnais ouvre deux pools (application + fixtures) : limiter chacun à trois
// connexions rend la suite stable sans changer la configuration de production.
function withTestConnectionLimits(raw: string): string {
  const url = new URL(raw);
  if (!url.searchParams.has("connection_limit")) {
    url.searchParams.set("connection_limit", "5");
  }
  if (!url.searchParams.has("pool_timeout")) {
    url.searchParams.set("pool_timeout", "20");
  }
  if (!url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", "15");
  }
  return url.toString();
}

export type TestApiOptions = {
  /** Profil renvoyé par le faux fournisseur Google (RF-05). */
  readonly googleProfile?: GoogleProfile;
  /** Code d'autorisation accepté par le faux fournisseur. */
  readonly googleCode?: string;
  /** Sonde de readiness remplacée : cas « base en panne » (doc 03 §2.6). */
  readonly databaseProbe?: DatabaseProbe;
};

export async function startTestApi(options: TestApiOptions = {}): Promise<TestApi> {
  loadRootEnv();
  if (process.env.DATABASE_URL === undefined) {
    throw new Error("DATABASE_URL est requis pour les tests d'intégration.");
  }
  process.env.DATABASE_URL = withTestConnectionLimits(process.env.DATABASE_URL);

  process.env.JWT_ACCESS_SECRET = TEST_JWT_SECRET;
  // Le serveur écoute sur un port éphémère : un `PORT` hérité du shell n'a pas
  // de sens ici et ferait échouer la validation d'environnement.
  delete process.env.PORT;

  const mailbox = createTestMailbox();
  const googleCode = options.googleCode ?? "code-google-valide";
  const googleProfile: GoogleProfile = options.googleProfile ?? {
    subject: "google-sub-test",
    email: "oauth-user@focus.local",
    displayName: "Compte Google",
    avatarUrl: null,
  };
  // Aucun test HTTP ne sort sur le réseau : le fournisseur Google est remplacé
  // par ce port, comme le port e-mail.
  const googleClient: GoogleOAuthClient = {
    authorizationUrl: (state) =>
      `https://accounts.google.test/authorize?state=${encodeURIComponent(state)}`,
    exchange: async (code) => {
      if (code !== googleCode) {
        throw new Error("code Google refusé par le faux fournisseur");
      }
      return googleProfile;
    },
  };
  // Même module que la production, avec les ports e-mail et Google remplacés :
  // aucun envoi réel et le jeton du lien reste lisible par le test.
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MAILER)
    .useValue(mailbox)
    .overrideProvider(GOOGLE_OAUTH_CLIENT)
    .useValue(googleClient);
  if (options.databaseProbe !== undefined) {
    builder.overrideProvider(DATABASE_PROBE).useValue(options.databaseProbe);
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter({ bodyLimit: HTTP_BODY_LIMIT_BYTES }), {
    logger: ["error"],
  });
  // Même configuration HTTP que `main.ts` : préfixe et CORS viennent de l'env.
  applyHttpConfig(app);
  await app.listen(0, "127.0.0.1");

  const address = app.getHttpServer().address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;
  const env = app.get<Env>(APP_ENV);

  const prisma = new PrismaClient();
  const exportService = app.get(ExportService);
  const accountPurge = app.get(AccountPurgeService);
  const trashPurge = app.get(TrashPurgeService);
  const stats = app.get(StatsService);
  const realtime = app.get(RealtimeService);
  const notifications = app.get(NotificationsService);
  const attachmentStorage = app.get<AttachmentStorage>(ATTACHMENT_STORAGE);
  const workspaceIds: string[] = [];
  const userIds: string[] = [];

  async function bearerToken(claims: TokenClaims): Promise<string> {
    // Un claim absent n'est pas envoyé du tout : `workspaceId: undefined`
    // passerait la validation de signature mais changerait le sens du test.
    const payload = claims.workspaceId === undefined ? {} : { workspaceId: claims.workspaceId };
    const signOptions: { subject: string; expiresIn?: number } = { subject: claims.userId };
    if (claims.expiresIn !== undefined) {
      signOptions.expiresIn = claims.expiresIn;
    }

    const jwt =
      claims.secret === undefined
        ? app.get(JwtService)
        : new JwtService({
            secret: claims.secret,
            signOptions: { issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE },
          });

    return `Bearer ${await jwt.signAsync(payload, signOptions)}`;
  }

  async function createWorkspace(label = "test"): Promise<TestWorkspace> {
    const userId = uuidV7();
    const workspaceId = uuidV7();
    await prisma.user.create({
      data: {
        id: userId,
        email: `test-${userId}@focus.local`,
        // Ce compte ne se connecte pas : les tests qui exercent /auth/register
        // passent par le vrai hachage Argon2id.
        passwordHash: "test-account-without-login",
        displayName: label,
        // Les attentes d'intégration sont en date civile UTC : le fuseau est
        // explicite plutôt que dépendant du défaut de production.
        timezone: "UTC",
      },
    });
    await prisma.workspace.create({
      data: { id: workspaceId, name: `Espace ${label}`, ownerId: userId, isPersonal: true },
    });
    await prisma.workspaceMember.create({
      data: { workspaceId, userId, role: "OWNER" },
    });
    workspaceIds.push(workspaceId);
    userIds.push(userId);
    return { userId, workspaceId };
  }

  async function addMember(
    workspaceId: string,
    role: "ADMIN" | "MEMBER" | "VIEWER",
  ): Promise<TestWorkspace> {
    const userId = uuidV7();
    await prisma.user.create({
      data: {
        id: userId,
        email: `member-${userId}@focus.local`,
        passwordHash: "test-account-without-login",
        displayName: `Membre ${role}`,
        timezone: "UTC",
      },
    });
    await prisma.workspaceMember.create({ data: { workspaceId, userId, role } });
    userIds.push(userId);
    return { userId, workspaceId };
  }

  async function deleteAccount(email: string): Promise<void> {
    // La cascade User → Workspace → Task/SyncChange est déclarée au schéma.
    await prisma.user.deleteMany({ where: { email } });
  }

  async function request(path: string, options: RequestOptions = {}): Promise<HttpResult> {
    const headers: Record<string, string> = { ...options.headers };
    if (options.authorization !== undefined) {
      headers.authorization = options.authorization;
    }

    const body =
      options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
    if (body !== undefined && headers["content-type"] === undefined) {
      headers["content-type"] = "application/json";
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      ...(options.redirect === undefined ? {} : { redirect: options.redirect }),
      ...(body === undefined ? {} : { body }),
    });
    const text = await response.text();
    const contentType = response.headers.get("content-type");
    const isJson = (contentType ?? "").includes("json");

    return {
      status: response.status,
      contentType,
      headers: response.headers,
      // Un export CSV n'est pas du JSON : le corps reste du texte brut.
      body: text.length === 0 ? null : isJson ? JSON.parse(text) : text,
    };
  }

  async function close(): Promise<void> {
    if (workspaceIds.length > 0) {
      await prisma.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
    }
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
    await app.close();
  }

  return {
    baseUrl,
    request,
    bearerToken,
    createWorkspace,
    addMember,
    deleteAccount,
    mailbox,
    processExports: () => exportService.processPending(),
    purgeAccounts: (now) => accountPurge.purgeExpired(now),
    purgeTrash: (workspaceId, now) => trashPurge.purgeExpired(now, workspaceId),
    stats,
    realtime,
    notifications,
    attachmentStorage,
    close,
  };
}
