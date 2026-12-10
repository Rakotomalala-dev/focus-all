import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, UseGuards } from "@nestjs/common";
import type { SavedView, SavedViewListResponse } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { WorkspaceWriteGuard } from "../workspaces/workspace-write.guard";
import { SavedViewsService } from "./saved-views.service";

// RF-14 : transport uniquement (N-1). L'espace de travail vient du jeton, jamais
// du corps ni des paramètres (N-3).
@Controller("saved-views")
@UseGuards(WorkspaceWriteGuard)
export class SavedViewsController {
  constructor(@Inject(SavedViewsService) private readonly views: SavedViewsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<SavedViewListResponse> {
    return this.views.list(auth);
  }

  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() body: unknown): Promise<SavedView> {
    return this.views.create(auth, body);
  }

  @Patch(":id")
  update(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<SavedView> {
    return this.views.update(auth, id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@CurrentAuth() auth: AuthContext, @Param("id") id: string): Promise<void> {
    await this.views.remove(auth, id);
  }
}
