import { Module } from "@nestjs/common";
import { WorkspacesModule } from "../workspaces/workspaces.module";
import { HABIT_REPOSITORY } from "./habit.repository";
import { HabitsController } from "./habits.controller";
import { HabitsService } from "./habits.service";
import { PrismaHabitRepository } from "./prisma-habit.repository";

@Module({
  imports: [WorkspacesModule],
  controllers: [HabitsController],
  providers: [
    HabitsService,
    { provide: HABIT_REPOSITORY, useClass: PrismaHabitRepository },
  ],
  exports: [HABIT_REPOSITORY, HabitsService],
})
export class HabitsModule {}
