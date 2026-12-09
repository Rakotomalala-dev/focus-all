import { Controller, Get, HttpCode, Inject, Param, Patch, Post, Query } from "@nestjs/common";
import type { NotificationListResponse, NotificationReadAllResponse } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { NotificationsService } from "./notifications.service";

// RF-53 : centre de notifications in-app.
@Controller("notifications")
export class NotificationsController {
  constructor(
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query() query: unknown,
  ): Promise<NotificationListResponse> {
    return this.notifications.list(auth, query);
  }

  @Patch(":id/read")
  @HttpCode(204)
  async markRead(@CurrentAuth() auth: AuthContext, @Param("id") id: string): Promise<void> {
    await this.notifications.markRead(auth, id);
  }

  @Post("read-all")
  readAll(@CurrentAuth() auth: AuthContext): Promise<NotificationReadAllResponse> {
    return this.notifications.markAllRead(auth);
  }
}
