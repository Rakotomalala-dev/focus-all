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
} from "@nestjs/common";
import type {
  WorkspaceInvitation,
  WorkspaceInvitationListResponse,
  WorkspaceInviteCode,
  WorkspaceListResponse,
  WorkspaceMember,
  WorkspaceMemberListResponse,
  WorkspacePresenceListResponse,
} from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { WorkspacesService } from "./workspaces.service";

// Controller = transport uniquement (N-1) : toute règle de rôle est dans le
// service, le workspace vient de l'URL et l'identité du jeton (N-3).
@Controller("workspaces")
export class WorkspacesController {
  constructor(@Inject(WorkspacesService) private readonly workspaces: WorkspacesService) {}

  @Get()
  listWorkspaces(@CurrentAuth() auth: AuthContext): Promise<WorkspaceListResponse> {
    return this.workspaces.listWorkspaces(auth);
  }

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

  // RF-80 : le code d'invitation s'accepte sans connaître l'espace, l'adresse
  // du compte connecté doit correspondre à celle invitée. Déclaré avant les
  // routes à paramètre pour rester lisible.
  @Post("invitations/accept")
  @HttpCode(201)
  acceptInvitation(
    @CurrentAuth() auth: AuthContext,
    @Body() body: unknown,
  ): Promise<WorkspaceMember> {
    return this.workspaces.acceptInvitation(auth, body);
  }

  // RF-80 : code partageable. Le code en clair n'est rendu qu'à la création ;
  // il s'accepte ensuite par la route commune d'invitation.
  @Post(":id/invite-code")
  @HttpCode(201)
  createInviteCode(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<WorkspaceInviteCode> {
    return this.workspaces.createInviteCode(auth, id, body);
  }

  @Get(":id/invitations")
  listInvitations(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
  ): Promise<WorkspaceInvitationListResponse> {
    return this.workspaces.listInvitations(auth, id);
  }

  @Post(":id/invitations")
  @HttpCode(201)
  inviteMember(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<WorkspaceInvitation> {
    return this.workspaces.inviteMember(auth, id, body);
  }

  @Delete(":id/invitations/:invitationId")
  @HttpCode(204)
  revokeInvitation(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Param("invitationId") invitationId: string,
  ): Promise<void> {
    return this.workspaces.revokeInvitation(auth, id, invitationId);
  }

  // RF-80 : présence. Un `VIEWER` peut signaler sa présence : ce n'est pas une
  // écriture de donnée partagée.
  @Post(":id/presence")
  @HttpCode(204)
  heartbeat(@CurrentAuth() auth: AuthContext, @Param("id") id: string): Promise<void> {
    return this.workspaces.heartbeat(auth, id);
  }

  @Get(":id/presence")
  listPresence(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
  ): Promise<WorkspacePresenceListResponse> {
    return this.workspaces.listPresence(auth, id);
  }
}
