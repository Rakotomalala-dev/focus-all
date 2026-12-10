import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  uuidSchema,
  workspaceMemberListResponseSchema,
  workspaceMemberRoleUpdateSchema,
  type WorkspaceMember,
  type WorkspaceMemberListResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import { WORKSPACE_REPOSITORY, type WorkspaceRepository } from "./workspace.repository";

const MANAGERS: readonly WorkspaceMember["role"][] = ["OWNER", "ADMIN"];

// RF-80 : les règles de rôle vivent ici, jamais dans le client ni dans le
// contrôleur. Un non-membre reçoit 404, pour ne pas révéler l'existence de
// l'espace.
@Injectable()
export class WorkspacesService {
  constructor(
    @Inject(WORKSPACE_REPOSITORY) private readonly workspaces: WorkspaceRepository,
  ) {}

  private async requireMembership(
    auth: AuthContext,
    rawWorkspaceId: string,
  ): Promise<{ workspaceId: string; role: WorkspaceMember["role"] }> {
    const workspaceId = uuidSchema.safeParse(rawWorkspaceId);
    if (!workspaceId.success) {
      throw new DomainError("workspace.not_found");
    }
    const role = await this.workspaces.roleOf(workspaceId.data, auth.userId);
    if (role === undefined) {
      throw new DomainError("workspace.not_found");
    }
    return { workspaceId: workspaceId.data, role };
  }

  private async requireManager(
    auth: AuthContext,
    rawWorkspaceId: string,
  ): Promise<string> {
    const { workspaceId, role } = await this.requireMembership(auth, rawWorkspaceId);
    if (!MANAGERS.includes(role)) {
      throw new DomainError("workspace.forbidden");
    }
    return workspaceId;
  }

  private async requireTarget(
    workspaceId: string,
    rawUserId: string,
  ): Promise<WorkspaceMember> {
    const userId = uuidSchema.safeParse(rawUserId);
    if (!userId.success) {
      throw new DomainError("workspace.member_not_found");
    }
    const member = await this.workspaces.findMember(workspaceId, userId.data);
    if (member === undefined) {
      throw new DomainError("workspace.member_not_found");
    }
    return member;
  }

  async listMembers(
    auth: AuthContext,
    rawWorkspaceId: string,
  ): Promise<WorkspaceMemberListResponse> {
    const { workspaceId } = await this.requireMembership(auth, rawWorkspaceId);
    return workspaceMemberListResponseSchema.parse({
      items: await this.workspaces.listMembers(workspaceId),
    });
  }

  // Un `ADMIN` gère les rôles sauf ceux d'`ADMIN` et d'`OWNER` : seul le
  // propriétaire nomme un administrateur ou touche au sien.
  async updateMemberRole(
    auth: AuthContext,
    rawWorkspaceId: string,
    rawUserId: string,
    rawBody: unknown,
  ): Promise<WorkspaceMember> {
    const parsed = workspaceMemberRoleUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const workspaceId = await this.requireManager(auth, rawWorkspaceId);
    const requesterRole = await this.workspaces.roleOf(workspaceId, auth.userId);
    const target = await this.requireTarget(workspaceId, rawUserId);

    if (target.role === "OWNER") {
      throw new DomainError("workspace.owner_immutable");
    }
    if (target.userId === auth.userId) {
      throw new DomainError("workspace.forbidden");
    }
    if (
      requesterRole === "ADMIN" &&
      (target.role === "ADMIN" || parsed.data.role === "ADMIN")
    ) {
      throw new DomainError("workspace.forbidden");
    }

    const updated = await this.workspaces.updateRole(
      workspaceId,
      target.userId,
      parsed.data.role,
    );
    if (updated === undefined) {
      throw new DomainError("workspace.member_not_found");
    }
    return updated;
  }

  async removeMember(
    auth: AuthContext,
    rawWorkspaceId: string,
    rawUserId: string,
  ): Promise<void> {
    const workspaceId = await this.requireManager(auth, rawWorkspaceId);
    const requesterRole = await this.workspaces.roleOf(workspaceId, auth.userId);
    const target = await this.requireTarget(workspaceId, rawUserId);

    if (target.role === "OWNER") {
      throw new DomainError("workspace.owner_immutable");
    }
    // Un administrateur ne peut pas révoquer un autre administrateur.
    if (requesterRole === "ADMIN" && target.role === "ADMIN") {
      throw new DomainError("workspace.forbidden");
    }

    const removed = await this.workspaces.removeMember(workspaceId, target.userId);
    if (!removed) {
      throw new DomainError("workspace.member_not_found");
    }
  }
}
