import { Injectable } from "@nestjs/common";
import type { RealtimeEvent, RealtimeEventType } from "@focus/contracts";
import { WebSocket } from "ws";

// Registre des sockets par espace. La diffusion est locale au processus : avec
// plusieurs instances, un bus (Redis) serait nécessaire ; le déploiement actuel
// n'en a qu'une (voir docs/03 §6.6).
@Injectable()
export class RealtimeService {
  private readonly clients = new Map<string, Set<WebSocket>>();

  add(workspaceId: string, socket: WebSocket): void {
    const set = this.clients.get(workspaceId) ?? new Set<WebSocket>();
    set.add(socket);
    this.clients.set(workspaceId, set);
  }

  remove(workspaceId: string, socket: WebSocket): void {
    const set = this.clients.get(workspaceId);
    if (set === undefined) {
      return;
    }
    set.delete(socket);
    if (set.size === 0) {
      this.clients.delete(workspaceId);
    }
  }

  /** Nombre de sockets ouvertes pour un espace (observabilité et tests). */
  connectionCount(workspaceId: string): number {
    return this.clients.get(workspaceId)?.size ?? 0;
  }

  publish(
    workspaceId: string,
    type: RealtimeEventType,
    entityId: string,
    actorId: string,
  ): void {
    const set = this.clients.get(workspaceId);
    if (set === undefined) {
      return;
    }
    const event: RealtimeEvent = {
      type,
      workspaceId,
      entityId,
      actorId,
      at: new Date().toISOString(),
    };
    const payload = JSON.stringify(event);
    for (const socket of set) {
      // `OPEN` est une constante de la classe, pas de l'instance.
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(payload);
      }
    }
  }
}
