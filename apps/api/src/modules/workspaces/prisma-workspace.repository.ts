import { Inject, Injectable } from "@nestjs/common";
import type { AssignableWorkspaceRole, WorkspaceMember } from "@focus/contracts";
import { PrismaService } from "../../database/prisma.service";
import { uuidV7 } from "../../common/uuid-v7";
import type {
  InvitationDraft,
  InvitationRow,
  PresenceRow,
  WorkspaceRepository,
} from "./workspace.repository";

const MEMBER_SELECT = {
  role: true,
  joinedAt: true,
  user: { select: { id: true, email: true, displayName: true, avatarUrl: true } },
} as const;

const INVITATION_SELECT = {
  id: true,
  workspaceId: true,
  email: true,
  role: true,
  expiresAt: true,
  acceptedAt: true,
  revokedAt: true,
  createdAt: true,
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

function toInvitation(row: {
  readonly id: string;
  readonly workspaceId: string;
  readonly email: string | null;
  readonly role: WorkspaceMember["role"];
  readonly expiresAt: Date;
  readonly acceptedAt: Date | null;
  readonly revokedAt: Date | null;
  readonly createdAt: Date;
}): InvitationRow {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    email: row.email,
    role: row.role,
    expiresAt: row.expiresAt,
    acceptedAt: row.acceptedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class PrismaWorkspaceRepository implements WorkspaceRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async listForUser(
    userId: string,
  ): Promise<readonly { id: string; name: string; role: WorkspaceMember["role"] }[]> {
    const rows = await this.prisma.workspaceMember.findMany({
      where: { userId },
      orderBy: { joinedAt: "asc" },
      select: { role: true, workspace: { select: { id: true, name: true } } },
    });
    return rows.map((row) => ({
      id: row.workspace.id,
      name: row.workspace.name,
      role: row.role,
    }));
  }

  async roleOf(workspaceId: string, userId: string): Promise<WorkspaceMember["role"] | undefined> {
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

  async findMember(workspaceId: string, userId: string): Promise<WorkspaceMember | undefined> {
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

  async workspaceName(workspaceId: string): Promise<string | undefined> {
    const row = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { name: true },
    });
    return row?.name;
  }

  async userName(userId: string): Promise<string | undefined> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { displayName: true },
    });
    return row?.displayName;
  }

  async userEmail(userId: string): Promise<string | undefined> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    return row?.email;
  }

  async memberExistsByEmail(workspaceId: string, email: string): Promise<boolean> {
    const row = await this.prisma.workspaceMember.findFirst({
      where: { workspaceId, user: { email } },
      select: { userId: true },
    });
    return row !== null;
  }

  async createInvitation(draft: InvitationDraft): Promise<InvitationRow> {
    // Une nouvelle invitation remplace les invitations encore en attente pour
    // la même adresse : un seul code valide à la fois. Un code partageable n'a
    // pas d'adresse, il ne remplace donc rien.
    if (draft.email !== null) {
      await this.prisma.workspaceInvitation.deleteMany({
        where: {
          workspaceId: draft.workspaceId,
          email: draft.email,
          acceptedAt: null,
          revokedAt: null,
        },
      });
    }
    const row = await this.prisma.workspaceInvitation.create({
      data: {
        id: uuidV7(),
        workspaceId: draft.workspaceId,
        email: draft.email,
        role: draft.role,
        tokenHash: draft.tokenHash,
        invitedById: draft.invitedById,
        expiresAt: draft.expiresAt,
      },
      select: INVITATION_SELECT,
    });
    return toInvitation(row);
  }

  async listInvitations(workspaceId: string): Promise<readonly InvitationRow[]> {
    const rows = await this.prisma.workspaceInvitation.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      select: INVITATION_SELECT,
    });
    return rows.map(toInvitation);
  }

  async revokeInvitation(workspaceId: string, invitationId: string): Promise<boolean> {
    const updated = await this.prisma.workspaceInvitation.updateMany({
      where: { id: invitationId, workspaceId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return updated.count > 0;
  }

  async findInvitationByTokenHash(tokenHash: string): Promise<InvitationRow | undefined> {
    const row = await this.prisma.workspaceInvitation.findUnique({
      where: { tokenHash },
      select: INVITATION_SELECT,
    });
    return row === null ? undefined : toInvitation(row);
  }

  async acceptInvitation(
    invitationId: string,
    workspaceId: string,
    userId: string,
    role: AssignableWorkspaceRole,
  ): Promise<WorkspaceMember> {
    return this.prisma.$transaction(async (tx) => {
      await tx.workspaceInvitation.updateMany({
        where: { id: invitationId, acceptedAt: null, revokedAt: null },
        data: { acceptedAt: new Date() },
      });
      const member = await tx.workspaceMember.upsert({
        where: { workspaceId_userId: { workspaceId, userId } },
        create: { workspaceId, userId, role },
        update: {},
        select: MEMBER_SELECT,
      });
      return toMember(member);
    });
  }

  async touchPresence(workspaceId: string, userId: string): Promise<void> {
    await this.prisma.workspacePresence.upsert({
      where: { workspaceId_userId: { workspaceId, userId } },
      create: { workspaceId, userId },
      update: { lastSeenAt: new Date() },
    });
  }

  async listPresence(workspaceId: string): Promise<readonly PresenceRow[]> {
    const rows = await this.prisma.workspacePresence.findMany({
      where: { workspaceId },
      orderBy: { lastSeenAt: "desc" },
      take: 100,
      select: {
        userId: true,
        lastSeenAt: true,
        user: { select: { displayName: true, avatarUrl: true } },
      },
    });
    return rows.map((row) => ({
      userId: row.userId,
      displayName: row.user.displayName,
      avatarUrl: row.user.avatarUrl,
      lastSeenAt: row.lastSeenAt,
    }));
  }
}
