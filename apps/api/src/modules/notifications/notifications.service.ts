import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  notificationListResponseSchema,
  notificationQuerySchema,
  notificationReadAllResponseSchema,
  uuidSchema,
  type NotificationListResponse,
  type NotificationReadAllResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { uuidV7 } from "../../common/uuid-v7";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import {
  NOTIFICATION_REPOSITORY,
  type NewNotification,
  type NotificationRepository,
} from "./notification.repository";

// Port d'écriture des producteurs serveur (rappels, résumés) : ils dépendent de
// cette interface et non du service complet, ce qui les rend testables sans
// base et empêche un client d'écrire dans l'historique.
export const NOTIFICATION_RECORDER = Symbol("NOTIFICATION_RECORDER");

export type NotificationRecorder = {
  readonly record: (input: Omit<NewNotification, "id">) => Promise<void>;
};

// RF-53 : le centre liste et acquitte ; il n'écrit jamais de contenu arbitraire
// depuis un client. `record` est utilisé par les producteurs serveur (rappels).
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private readonly notifications: NotificationRepository,
  ) {}

  async record(
    input: Omit<NewNotification, "id">,
  ): Promise<void> {
    await this.notifications.record({ ...input, id: uuidV7() });
  }

  async list(auth: AuthContext, rawQuery: unknown): Promise<NotificationListResponse> {
    const parsed = notificationQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const page = await this.notifications.list(auth.userId, {
      ...(parsed.data.cursor === undefined ? {} : { cursor: parsed.data.cursor }),
      unreadOnly: parsed.data.unreadOnly,
      limit: parsed.data.limit,
    });

    return notificationListResponseSchema.parse({
      items: page.rows,
      nextCursor: page.nextCursor,
      unreadCount: page.unreadCount,
    });
  }

  async markRead(auth: AuthContext, rawId: string): Promise<void> {
    const parsed = uuidSchema.safeParse(rawId);
    if (!parsed.success) {
      throw new DomainError("notification.not_found");
    }
    if (!(await this.notifications.markRead(auth.userId, parsed.data))) {
      throw new DomainError("notification.not_found");
    }
  }

  async markAllRead(auth: AuthContext): Promise<NotificationReadAllResponse> {
    return notificationReadAllResponseSchema.parse({
      updated: await this.notifications.markAllRead(auth.userId),
    });
  }
}
