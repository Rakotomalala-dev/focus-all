import { z } from "zod";
import { isoDateTimeSchema, uuidSchema } from "./task";

// RF-53 : centre de notifications in-app. Historique en lecture seule côté
// contenu ; seul l'état lu/non lu change.

export const NOTIFICATION_KINDS = ["REMINDER", "INVITATION", "MENTION", "SUMMARY"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export const notificationKindSchema = z.enum(NOTIFICATION_KINDS);

export const notificationSchema = z.object({
  id: uuidSchema,
  kind: notificationKindSchema,
  title: z.string().min(1).max(200),
  body: z.string().max(500),
  taskId: uuidSchema.nullable(),
  readAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
});

export type NotificationItem = z.output<typeof notificationSchema>;

export const notificationListResponseSchema = z.object({
  items: z.array(notificationSchema),
  nextCursor: z.string().min(1).nullable(),
  /** Nombre de notifications non lues, indépendant de la page demandée. */
  unreadCount: z.number().int().min(0),
});

export type NotificationListResponse = z.output<typeof notificationListResponseSchema>;

export const notificationQuerySchema = z.object({
  cursor: uuidSchema.optional(),
  unreadOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
  /** 1 à 100 ; défaut 25. */
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type NotificationQuery = z.output<typeof notificationQuerySchema>;

export const notificationReadAllResponseSchema = z.object({
  updated: z.number().int().min(0),
});

export type NotificationReadAllResponse = z.output<typeof notificationReadAllResponseSchema>;
