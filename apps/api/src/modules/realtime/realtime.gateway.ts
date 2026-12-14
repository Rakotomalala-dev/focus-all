import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import {
  REALTIME_UNAUTHORIZED_CLOSE_CODE,
  uuidSchema,
  workspaceRoleSchema,
} from "@focus/contracts";
import { Server as HttpServer, type IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { APP_ENV } from "../../config/app-config.module";
import type { Env } from "../../config/env.schema";
import {
  WORKSPACE_REPOSITORY,
  type WorkspaceRepository,
} from "../workspaces/workspace.repository";
import { RealtimeService } from "./realtime.service";

const REALTIME_PATH = "/realtime";

type SocketIdentity = {
  readonly userId: string;
  readonly workspaceId: string;
};

// RF-80 : canal temps réel. Le navigateur ne peut pas envoyer d'en-tête
// `Authorization` lors du handshake, donc le jeton d'accès (courte durée) passe
// dans la query. Il n'est jamais journalisé. Le workspace vient du jeton et
// l'adhésion est vérifiée en base à chaque connexion.
@Injectable()
export class RealtimeGateway implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RealtimeGateway.name);
  private server: HttpServer | null = null;
  private wss: WebSocketServer | null = null;

  constructor(
    @Inject(HttpAdapterHost) private readonly adapterHost: HttpAdapterHost,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(APP_ENV) private readonly env: Env,
    @Inject(WORKSPACE_REPOSITORY) private readonly workspaces: WorkspaceRepository,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  private readonly onUpgrade = (
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void => {
    this.handleUpgrade(request, socket, head).catch(() => {
      socket.destroy();
    });
  };

  onApplicationBootstrap(): void {
    // Même serveur HTTP que Fastify : un seul port, un seul certificat. Le
    // type de retour de l'adaptateur est `any` ; la garde le ramène à `Server`
    // sans assertion (TS-2).
    const server = this.adapterHost.httpAdapter.getHttpServer();
    if (!(server instanceof HttpServer)) {
      return;
    }
    this.server = server;
    this.wss = new WebSocketServer({ noServer: true });
    server.on("upgrade", this.onUpgrade);
  }

  onApplicationShutdown(): void {
    if (this.server !== null) {
      this.server.off("upgrade", this.onUpgrade);
      this.server = null;
    }
    this.wss?.close();
    this.wss = null;
  }

  private async handleUpgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): Promise<void> {
    const wss = this.wss;
    if (wss === null) {
      socket.destroy();
      return;
    }

    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname !== `${this.env.API_PREFIX}${REALTIME_PATH}`) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    const token = url.searchParams.get("token");
    const identity = token === null ? undefined : await this.authenticate(token);

    // Le refus passe par une fermeture WebSocket (`4401`), pas par une réponse
    // HTTP 401 : le navigateur traduit un refus de handshake en code 1006, que
    // le client ne peut pas distinguer d'une coupure réseau.
    wss.handleUpgrade(request, socket, head, (client) => {
      if (identity === undefined) {
        client.close(REALTIME_UNAUTHORIZED_CLOSE_CODE, "unauthorized");
        return;
      }
      this.subscribe(client, identity);
    });
  }

  // Le jeton doit être signé, non expiré, et l'utilisateur encore membre de
  // l'espace : la révocation d'un membre coupe la diffusion à la reconnexion.
  private async authenticate(token: string): Promise<SocketIdentity | undefined> {
    let payload: Record<string, unknown>;
    try {
      payload = await this.jwt.verifyAsync<Record<string, unknown>>(token);
    } catch {
      return undefined;
    }

    const userId = uuidSchema.safeParse(payload.sub);
    const workspaceId = uuidSchema.safeParse(payload.workspaceId);
    if (!userId.success || !workspaceId.success) {
      return undefined;
    }

    const role = await this.workspaces.roleOf(workspaceId.data, userId.data);
    if (role === undefined || !workspaceRoleSchema.safeParse(role).success) {
      return undefined;
    }

    return { userId: userId.data, workspaceId: workspaceId.data };
  }

  private subscribe(client: WebSocket, identity: SocketIdentity): void {
    this.realtime.add(identity.workspaceId, client);
    // Trace d'exploitation : on ne journalise jamais le jeton, seulement l'espace.
    this.logger.log(`Canal temps réel ouvert (espace ${identity.workspaceId})`);

    // Battement de cœur : le client doit répondre `pong` au `ping`. Sans
    // réponse au tour suivant, la connexion est morte (réseau coupé, onglet
    // suspendu) et on la ferme pour ne pas garder un abonné fantôme.
    let isAlive = true;
    const heartbeat = setInterval(() => {
      if (!isAlive) {
        client.terminate();
        return;
      }
      isAlive = false;
      client.ping();
    }, this.env.REALTIME_HEARTBEAT_MS);
    heartbeat.unref();
    client.on("pong", () => {
      isAlive = true;
    });

    client.on("close", () => {
      clearInterval(heartbeat);
      this.realtime.remove(identity.workspaceId, client);
      this.logger.log(`Canal temps réel fermé (espace ${identity.workspaceId})`);
    });
    // `error` précède toujours `close` : le nettoyage et la trace restent dans
    // le seul gestionnaire `close`.
    client.on("error", () => {
      client.terminate();
    });

    // Message d'accueil : le client sait que le canal est prêt avant toute
    // mutation (les tests l'attendent au lieu d'une temporisation).
    client.send(JSON.stringify({ type: "ready", workspaceId: identity.workspaceId }));
  }
}
