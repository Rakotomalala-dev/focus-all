import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch } from "@nestjs/common";
import type { WorkspaceMember, WorkspaceMemberListResponse } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { WorkspacesService } from "./workspaces.service";

// Controller = transport uniquement (N-1) : toute règle de rôle est dans le
// service, le workspace vient de l'URL et l'identité du jeton (N-3).
@Controller("workspaces")
export class WorkspacesController {
  constructor(@Inject(WorkspacesService) private readonly workspaces: WorkspacesService) {}

  @Get(":id/members")
  listMembers(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
  ): Promise<WorkspaceMemberListResponse> {
    return this.workspaces.listMembers(auth, id);
  }

  @Patch(":id/members/:userId")
  updateMemberRole(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Param("userId") userId: string,
    @Body() body: unknown,
  ): Promise<WorkspaceMember> {
    return this.workspaces.updateMemberRole(auth, id, userId, body);
  }

  @Delete(":id/members/:userId")
  @HttpCode(204)
  removeMember(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ): Promise<void> {
    return this.workspaces.removeMember(auth, id, userId);
  }
}
