import { Body, Controller, HttpCode, Param, Post, Patch, Delete, Get, Query, UseGuards } from "@nestjs/common";
import type { FocusSession } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { Inject } from "@nestjs/common";
import { WorkspaceWriteGuard } from "../workspaces/workspace-write.guard";
import { FocusSessionsService } from "./focus-sessions.service";

// RF-80 : un `VIEWER` ne crée ni ne modifie de session de focus.
@Controller("focus-sessions")
@UseGuards(WorkspaceWriteGuard)
export class FocusSessionsController {
  constructor(@Inject(FocusSessionsService) private readonly service: FocusSessionsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext, @Query("taskId") taskId?: string): Promise<{
    items: readonly FocusSession[];
    nextCursor: string | null;
  }> {
    return this.service.list(auth, taskId);
  }

  @Post()
  @HttpCode(201)
  start(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<FocusSession> {
    return this.service.start(auth, body);
  }

  @Patch(":id")
  @HttpCode(200)
  update(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<FocusSession> {
    return this.service.update(auth, id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@CurrentAuth() auth: AuthContext, @Param("id") id: string): Promise<void> {
    return this.service.remove(auth, id);
  }
}
