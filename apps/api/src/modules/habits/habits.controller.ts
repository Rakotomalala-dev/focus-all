import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import type { HabitListResponse, HabitSummary } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { WorkspaceWriteGuard } from "../workspaces/workspace-write.guard";
import { HabitsService } from "./habits.service";

// RF-80 : un `VIEWER` reçoit 403 sur toute écriture, la lecture reste permise.
@Controller("habits")
@UseGuards(WorkspaceWriteGuard)
export class HabitsController {
  constructor(
    @Inject(HabitsService) private readonly service: HabitsService,
  ) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<HabitListResponse> {
    return this.service.list(auth);
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentAuth() auth: AuthContext,
    @Body() body: unknown,
  ): Promise<HabitSummary> {
    return this.service.create(auth, body);
  }

  @Patch(":id")
  @HttpCode(200)
  update(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<HabitSummary> {
    return this.service.update(auth, id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
  ): Promise<void> {
    return this.service.remove(auth, id);
  }

  @Post(":id/check")
  @HttpCode(200)
  check(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<HabitSummary> {
    return this.service.check(auth, id, body);
  }

  @Delete(":id/check")
  @HttpCode(200)
  uncheck(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Query("date") date?: string,
  ): Promise<HabitSummary> {
    return this.service.uncheck(auth, id, date);
  }
}
