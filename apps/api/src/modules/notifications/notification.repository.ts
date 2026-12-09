import type { NotificationItem } from "@focus/contracts";

// RF-53 : historique in-app, toujours scopé à l'utilisateur de la session.
export type NewNotification = {
  readonly id: string;
  readonly workspaceId: string;
  readonly userId: string;
  readonly kind: NotificationItem["kind"];
  readonly title: string;
  readonly body: string;
  readonly taskId: string | null;
};

export type NotificationPage = {
  readonly rows: readonly NotificationItem[];
  readonly nextCursor: string | null;
  readonly unreadCount: number;
};

export interface NotificationRepository {
  record(input: NewNotification): Promise<void>;
  list(
    userId: string,
    query: { readonly cursor?: string; readonly unreadOnly: boolean; readonly limit: number },
  ): Promise<NotificationPage>;
  markRead(userId: string, id: string): Promise<boolean>;
  markAllRead(userId: string): Promise<number>;
}

export const NOTIFICATION_REPOSITORY = "NOTIFICATION_REPOSITORY";
