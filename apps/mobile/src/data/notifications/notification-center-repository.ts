import {
  notificationListResponseSchema,
  notificationReadAllResponseSchema,
  type NotificationListResponse,
  type NotificationReadAllResponse,
} from "@focus/contracts";
import type { HttpClient, HttpQuery } from "../http/client";

// RF-53 : lecture de l'historique et acquittement. Aucune écriture de contenu.
export const NOTIFICATIONS_PATH = "/notifications";

export type NotificationCenterQuery = {
  readonly cursor?: string;
  readonly unreadOnly?: boolean;
};

export type NotificationCenterRepository = {
  readonly list: (query: NotificationCenterQuery) => Promise<NotificationListResponse>;
  readonly markRead: (id: string) => Promise<void>;
  readonly markAllRead: () => Promise<NotificationReadAllResponse>;
};

function toQuery(query: NotificationCenterQuery): HttpQuery {
  return {
    ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
    ...(query.unreadOnly === true ? { unreadOnly: true } : {}),
  };
}

export function createNotificationCenterRepository(
  http: HttpClient,
): NotificationCenterRepository {
  return {
    list: (query) =>
      http.get(NOTIFICATIONS_PATH, notificationListResponseSchema, toQuery(query)),
    markRead: (id) =>
      http.patch(`${NOTIFICATIONS_PATH}/${id}/read`, {}, { parse: (): void => undefined }),
    markAllRead: () =>
      http.post(`${NOTIFICATIONS_PATH}/read-all`, {}, notificationReadAllResponseSchema),
  };
}
