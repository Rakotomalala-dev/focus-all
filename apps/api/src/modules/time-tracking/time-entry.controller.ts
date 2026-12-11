import { Body, Controller, Post, Get, Patch, Delete, Param, Query, HttpCode, UseGuards } from "@nestjs/common";
import type { TimeEntry, TimeEntryListResponse } from "@focus/contracts";
import { CurrentAuth } from "../auth/current-auth.decorator";
import type { AuthContext } from "../auth/auth-context";
import { Inject } from "@nestjs/common";
import { WorkspaceWriteGuard } from "../workspaces/workspace-write.guard";
import { TimeTrackingService } from "./time-tracking.service";

// RF-80 : un `VIEWER` lit le temps suivi mais n'en écrit pas.
@Controller("time-entries")
@UseGuards(WorkspaceWriteGuard)
export class TimeEntryController {
  constructor(
    @Inject(TimeTrackingService) private readonly service: TimeTrackingService,
  ) {}

  @Post("start")
  @HttpCode(201)
  startTimer(
    @CurrentAuth() auth: AuthContext,
    @Body() body: unknown,
  ): Promise<TimeEntry> {
    return this.service.startTimer(auth, body);
  }

  @Post("stop/:id")
  @HttpCode(200)
  stopTimer(
    @Param("id") rawId: string,
    @CurrentAuth() auth: AuthContext,
  ): Promise<TimeEntry> {
    return this.service.stopTimer(auth, rawId);
  }

  @Post("manual")
  @HttpCode(201)
  createManual(
    @Body() body: unknown,
    @CurrentAuth() auth: AuthContext,
  ): Promise<TimeEntry> {
    return this.service.createManual(auth, body);
  }

  @Patch(":id")
  @HttpCode(200)
  updateEntry(
    @Param("id") rawId: string,
    @Body() rawBody: unknown,
    @CurrentAuth() auth: AuthContext,
  ): Promise<TimeEntry> {
    return this.service.update(auth, rawId, rawBody);
  }

  @Delete(":id")
  @HttpCode(204)
  removeEntry(
    @Param("id") rawId: string,
    @CurrentAuth() auth: AuthContext,
  ): Promise<void> {
    return this.service.remove(auth, rawId);
  }

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query("taskId") taskId?: string,
  ): Promise<TimeEntryListResponse> {
    return this.service.list(auth, taskId);
  }

  @Get("active")
  findActive(
    @CurrentAuth() auth: AuthContext,
  ): Promise<TimeEntry | null> {
    return this.service.findActive(auth);
  }
}