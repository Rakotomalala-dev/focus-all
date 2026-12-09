import { Module } from "@nestjs/common";
import { NOTIFICATION_REPOSITORY } from "./notification.repository";
import { NotificationsController } from "./notifications.controller";
import {
  NOTIFICATION_RECORDER,
  NotificationsService,
  type NotificationRecorder,
} from "./notifications.service";
import { PrismaNotificationRepository } from "./prisma-notification.repository";

@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    { provide: NOTIFICATION_REPOSITORY, useClass: PrismaNotificationRepository },
    {
      provide: NOTIFICATION_RECORDER,
      useFactory: (service: NotificationsService): NotificationRecorder => ({
        record: (input) => service.record(input),
      }),
      inject: [NotificationsService],
    },
  ],
  // Les producteurs serveur (rappels) enregistrent l'historique.
  exports: [NotificationsService, NOTIFICATION_RECORDER],
})
export class NotificationsModule {}
