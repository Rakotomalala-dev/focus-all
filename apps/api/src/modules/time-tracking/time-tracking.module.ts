import { Module } from "@nestjs/common";
import { TimeEntryController } from "./time-entry.controller";
import { TimeTrackingService } from "./time-tracking.service";
import { TIME_ENTRY_REPOSITORY } from "./time-entry.repository";
import { PrismaTimeEntryRepository } from "./prisma-time-entry.repository";
import { TasksModule } from "../tasks/tasks.module";
import { WorkspacesModule } from "../workspaces/workspaces.module";

@Module({
  imports: [TasksModule, WorkspacesModule],
  controllers: [TimeEntryController],
  providers: [
    TimeTrackingService,
    {
      provide: TIME_ENTRY_REPOSITORY,
      useClass: PrismaTimeEntryRepository,
    },
  ],
  exports: [TIME_ENTRY_REPOSITORY, TimeTrackingService],
})
export class TimeTrackingModule {}