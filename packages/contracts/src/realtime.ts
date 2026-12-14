import { z } from "zod";
import { uuidSchema } from "./task";

// RF-80 : messages du canal temps réel. Un seul schéma partagé évite une
// divergence entre le serveur, le client mobile et les tests.
export const REALTIME_EVENT_TYPES = [
  "task.created",
  "task.updated",
  "task.deleted",
  "comment.created",
  "comment.deleted",
  "presence.updated",
] as const;

// Code de fermeture applicatif « authentification refusée » : le client sait
// qu'il doit rafraîchir le jeton avant de rouvrir le canal.
export const REALTIME_UNAUTHORIZED_CLOSE_CODE = 4401;

export const realtimeEventTypeSchema = z.enum(REALTIME_EVENT_TYPES);
export type RealtimeEventType = z.output<typeof realtimeEventTypeSchema>;

// `entityId` désigne la tâche, le commentaire ou l'utilisateur concerné.
export const realtimeEventSchema = z.object({
  type: realtimeEventTypeSchema,
  workspaceId: uuidSchema,
  entityId: uuidSchema,
  actorId: uuidSchema,
  at: z.string().datetime(),
});
export type RealtimeEvent = z.output<typeof realtimeEventSchema>;

// Premier message : le canal est authentifié et abonné à cet espace.
export const realtimeReadySchema = z.object({
  type: z.literal("ready"),
  workspaceId: uuidSchema,
});
export type RealtimeReady = z.output<typeof realtimeReadySchema>;

export const realtimeMessageSchema = z.discriminatedUnion("type", [
  realtimeEventSchema,
  realtimeReadySchema,
]);
export type RealtimeMessage = z.output<typeof realtimeMessageSchema>;
