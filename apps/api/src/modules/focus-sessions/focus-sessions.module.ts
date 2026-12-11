import { Module } from "@nestjs/common";
import { TasksModule } from "../tasks/tasks.module";
import { WorkspacesModule } from "../workspaces/workspaces.module";
import { PrismaFocusSessionRepository } from "./prisma-focus-session.repository";
import { FOCUS_SESSION_REPOSITORY } from "./focus-session.repository";
import { FocusSessionsController } from "./focus-sessions.controller";
import { FocusSessionsService } from "./focus-sessions.service";

@Module({
  imports: [TasksModule, WorkspacesModule],
  controllers: [FocusSessionsController],
  providers: [
    FocusSessionsService,
    {
      provide: FOCUS_SESSION_REPOSITORY,
      useClass: PrismaFocusSessionRepository,
    },
  ],
  exports: [FOCUS_SESSION_REPOSITORY, FocusSessionsService],
})
export class FocusSessionsModule {}
