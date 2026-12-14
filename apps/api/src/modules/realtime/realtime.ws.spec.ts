import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import {
  realtimeMessageSchema,
  taskSchema,
  type RealtimeEvent,
} from "@focus/contracts";
import { startTestApi, type TestApi, type TestWorkspace } from "../../../test/helpers/test-api";

// RF-80 : canal temps réel. Un événement de mutation doit atteindre les autres
// membres du même espace en moins de 2 s, et jamais un autre espace. La latence
// mesurée est celle de la diffusion (horodatage serveur → réception), pas celle
// de l'écriture en base, qui dépend du réseau vers Postgres.
const REALTIME_PATH = "/api/v1/realtime";
const MAX_LATENCY_MS = 2_000;
// Battement accéléré : le test de connexion morte dure moins de deux secondes
// au lieu de deux minutes avec la valeur par défaut (30 s).
process.env.REALTIME_HEARTBEAT_MS = "150";

type Received = {
  readonly event: RealtimeEvent;
  readonly receivedAt: number;
};

type OpenSocket = {
  readonly socket: WebSocket;
  readonly received: Received[];
};

function rawToken(bearer: string): string {
  return bearer.replace(/^Bearer\s+/i, "");
}

function socketUrl(baseUrl: string, token: string): string {
  const url = new URL(`${baseUrl.replace(/^http/, "ws")}${REALTIME_PATH}`);
  url.searchParams.set("token", token);
  return url.toString();
}

async function openSocket(baseUrl: string, token: string): Promise<OpenSocket> {
  const socket = new WebSocket(socketUrl(baseUrl, token));
  const received: Received[] = [];

  socket.on("message", (data) => {
    const parsed = realtimeMessageSchema.safeParse(JSON.parse(String(data)));
    if (parsed.success && parsed.data.type !== "ready") {
      received.push({ event: parsed.data, receivedAt: Date.now() });
    }
  });

  // `ready` prouve que le serveur a abonné le socket à l'espace : attendre
  // seulement `open` laisserait une course avec le premier événement.
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("ouverture du socket expirée")), 5_000);
    socket.on("message", (data) => {
      const parsed = realtimeMessageSchema.safeParse(JSON.parse(String(data)));
      if (parsed.success && parsed.data.type === "ready") {
        clearTimeout(timer);
        resolve();
      }
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });

  return { socket, received };
}

// Les événements sont mis en tampon : appeler ceci après la requête ne perd
// rien, même si la diffusion précède la réponse HTTP.
async function waitForEvent(
  socket: OpenSocket,
  type: RealtimeEvent["type"],
  timeoutMs = MAX_LATENCY_MS,
): Promise<{ event: RealtimeEvent; latencyMs: number }> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const poll = setInterval(() => {
      const index = socket.received.findIndex((item) => item.event.type === type);
      if (index !== -1) {
        clearInterval(poll);
        const [item] = socket.received.splice(index, 1);
        if (item === undefined) {
          reject(new Error("événement introuvable"));
          return;
        }
        resolve({
          event: item.event,
          latencyMs: item.receivedAt - Date.parse(item.event.at),
        });
        return;
      }
      if (Date.now() > deadline) {
        clearInterval(poll);
        reject(new Error(`aucun événement ${type} reçu en ${timeoutMs} ms`));
      }
    }, 5);
  });
}

function percentile(values: readonly number[], ratio: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1);
  return sorted[Math.max(0, index)] ?? 0;
}

describe("Temps réel (RF-80)", () => {
  let api: TestApi;
  let owner: TestWorkspace;
  let member: TestWorkspace;
  const sockets: WebSocket[] = [];

  async function token(membership: TestWorkspace): Promise<string> {
    return rawToken(
      await api.bearerToken({
        userId: membership.userId,
        workspaceId: membership.workspaceId,
      }),
    );
  }

  function authorization(membership: TestWorkspace): Promise<string> {
    return api.bearerToken({
      userId: membership.userId,
      workspaceId: membership.workspaceId,
    });
  }

  beforeAll(async () => {
    api = await startTestApi();
    owner = await api.createWorkspace("realtime-owner");
    member = await api.addMember(owner.workspaceId, "MEMBER");
  });

  afterAll(async () => {
    for (const socket of sockets) {
      socket.terminate();
    }
    await api.close();
  });

  it("ferme une connexion qui ne répond pas au battement de cœur", async () => {
    const socket = new WebSocket(socketUrl(api.baseUrl, await token(member)), {
      autoPong: false,
    });
    sockets.push(socket);

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("ready non reçu")), 5_000);
      socket.on("message", (data) => {
        const parsed = realtimeMessageSchema.safeParse(JSON.parse(String(data)));
        if (parsed.success && parsed.data.type === "ready") {
          clearTimeout(timer);
          resolve();
        }
      });
    });

    const code = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("socket mort non fermé")), 5_000);
      socket.once("close", (closed) => {
        clearTimeout(timer);
        resolve(closed);
      });
    });

    // Le serveur termine la connexion : pas de trame de fermeture propre.
    expect(code).toBe(1006);
  });

  it("refuse un jeton invalide en fermant avec 4401", async () => {
    const socket = new WebSocket(socketUrl(api.baseUrl, "jeton-invalide"));
    sockets.push(socket);

    let receivedMessage = false;
    socket.on("message", () => {
      receivedMessage = true;
    });
    const code = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("socket non fermé")), 5_000);
      socket.once("close", (closed) => {
        clearTimeout(timer);
        resolve(closed);
      });
    });

    // Le client peut distinguer un refus d'authentification (4401) d'une
    // coupure réseau (1006) : il rafraîchit le jeton au lieu de boucler.
    expect(code).toBe(4401);
    expect(receivedMessage).toBe(false);
  });

  it("diffuse une tâche créée à l'autre membre du même espace seulement", async () => {
    const ownerSocket = await openSocket(api.baseUrl, await token(owner));
    sockets.push(ownerSocket.socket);
    const stranger = await api.createWorkspace("realtime-stranger");
    const strangerSocket = await openSocket(api.baseUrl, await token(stranger));
    sockets.push(strangerSocket.socket);

    const created = await api.request("/api/v1/tasks", {
      method: "POST",
      authorization: await authorization(member),
      body: { title: "Tâche temps réel" },
    });
    expect(created.status).toBe(201);
    const task = taskSchema.parse(created.body);

    const { event, latencyMs } = await waitForEvent(ownerSocket, "task.created");
    expect(event.entityId).toBe(task.id);
    expect(event.actorId).toBe(member.userId);
    expect(latencyMs).toBeLessThan(MAX_LATENCY_MS);

    // Un autre espace ne reçoit rien : le canal est scopé par le jeton.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(strangerSocket.received).toHaveLength(0);
  });

  it("diffuse un commentaire et un changement de présence", async () => {
    const socket = await openSocket(api.baseUrl, await token(owner));
    sockets.push(socket.socket);

    const created = await api.request("/api/v1/tasks", {
      method: "POST",
      authorization: await authorization(owner),
      body: { title: "Tâche commentée temps réel" },
    });
    const task = taskSchema.parse(created.body);

    const comment = await api.request(`/api/v1/tasks/${task.id}/comments`, {
      method: "POST",
      authorization: await authorization(member),
      body: { body: "Vu en direct" },
    });
    expect(comment.status).toBe(201);
    const commentEvent = await waitForEvent(socket, "comment.created");
    expect(commentEvent.event.actorId).toBe(member.userId);
    expect(commentEvent.latencyMs).toBeLessThan(MAX_LATENCY_MS);

    const heartbeat = await api.request(`/api/v1/workspaces/${owner.workspaceId}/presence`, {
      method: "POST",
      authorization: await authorization(member),
    });
    expect(heartbeat.status).toBe(204);
    const presence = await waitForEvent(socket, "presence.updated");
    expect(presence.event.entityId).toBe(member.userId);
    expect(presence.latencyMs).toBeLessThan(MAX_LATENCY_MS);
  });

  it("garde un p95 de diffusion sous 2 s sur dix créations", async () => {
    const socket = await openSocket(api.baseUrl, await token(owner));
    sockets.push(socket.socket);
    const latencies: number[] = [];

    for (let index = 0; index < 10; index += 1) {
      const response = await api.request("/api/v1/tasks", {
        method: "POST",
        authorization: await authorization(member),
        body: { title: `Diffusion ${index}` },
      });
      expect(response.status).toBe(201);
      const { latencyMs } = await waitForEvent(socket, "task.created");
      latencies.push(latencyMs);
    }

    expect(percentile(latencies, 0.95)).toBeLessThan(MAX_LATENCY_MS);
  });
});
