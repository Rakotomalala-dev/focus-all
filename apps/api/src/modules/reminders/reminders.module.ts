import { Module } from "@nestjs/common";
import { AppConfigModule } from "../../config/app-config.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ExpoPushSender, PUSH_SENDER } from "./expo-push.sender";
import { PrismaReminderRepository } from "./prisma-reminder.repository";
import { REMINDER_REPOSITORY } from "./reminder.repository";
import { RemindersController } from "./reminders.controller";
import { RemindersService } from "./reminders.service";
import { RemindersWorker } from "./reminders.worker";
import { VapidWebPushSender, WEB_PUSH_SENDER } from "./web-push.sender";

@Module({
  imports: [AppConfigModule, NotificationsModule],
  controllers: [RemindersController],
  providers: [
    RemindersService,
    RemindersWorker,
    { provide: REMINDER_REPOSITORY, useClass: PrismaReminderRepository },
    { provide: PUSH_SENDER, useClass: ExpoPushSender },
    { provide: WEB_PUSH_SENDER, useClass: VapidWebPushSender },
  ],
  // Les tâches replanifient leurs rappels après chaque écriture (RF-50).
  exports: [RemindersService, PUSH_SENDER],
})
export class RemindersModule {}
