import { Inject, Injectable } from "@nestjs/common";
import type { AssignableWorkspaceRole, WorkspaceMember } from "@focus/contracts";
import { PrismaService } from "../../database/prisma.service";
import type { WorkspaceRepository } from "./workspace.repository";

const MEMBER_SELECT = {
  role: true,
  joinedAt: true,
  user: { select: { id: true, email: true, displayName: true, avatarUrl: true } },
} as const;

type MemberRow = {
  readonly role: WorkspaceMember["role"];
  readonly joinedAt: Date;
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly displayName: string;
    readonly avatarUrl: string | null;
  };
};

function toMember(row: MemberRow): WorkspaceMember {
  return {
    userId: row.user.id,
    email: row.user.email,
    displayName: row.user.displayName,
    avatarUrl: row.user.avatarUrl,
    role: row.role,
    joinedAt: row.joinedAt.toISOString(),
  };
}

@Injectable()
export class PrismaWorkspaceRepository implements WorkspaceRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async roleOf(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceMember["role"] | undefined> {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
    return membership?.role;
  }

  async listMembers(workspaceId: string): Promise<readonly WorkspaceMember[]> {
    const rows = await this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      // L'ordre est stable : le propriétaire d'abord, puis l'ancienneté.
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
      select: MEMBER_SELECT,
    });
    return rows.map(toMember);
  }

  async findMember(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceMember | undefined> {
    const row = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: MEMBER_SELECT,
    });
    return row === null ? undefined : toMember(row);
  }

  async updateRole(
    workspaceId: string,
    userId: string,
    role: AssignableWorkspaceRole,
  ): Promise<WorkspaceMember | undefined> {
    const row = await this.prisma.workspaceMember.update({
      where: { workspaceId_userId: { workspaceId, userId } },
      data: { role },
      select: MEMBER_SELECT,
    });
    return toMember(row);
  }

  async removeMember(workspaceId: string, userId: string): Promise<boolean> {
    const deleted = await this.prisma.workspaceMember.deleteMany({
      where: { workspaceId, userId },
    });
    return deleted.count > 0;
  }
}
