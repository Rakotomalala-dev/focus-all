import { BadRequestException, Inject, Injectable, Optional } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import {
  uuidSchema,
  workspaceInvitationAcceptSchema,
  workspaceInvitationDraftSchema,
  workspaceInvitationListResponseSchema,
  workspaceInviteCodeDraftSchema,
  workspaceInviteCodeSchema,
  workspaceListResponseSchema,
  workspaceMemberListResponseSchema,
  workspaceMemberRoleUpdateSchema,
  workspacePresenceListResponseSchema,
  type WorkspaceInvitation,
  type WorkspaceInvitationListResponse,
  type WorkspaceInviteCode,
  type WorkspaceListResponse,
  type WorkspaceMember,
  type WorkspaceMemberListResponse,
  type WorkspacePresenceListResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import { MAILER, type Mailer } from "../auth/mailer";
import { RealtimeService } from "../realtime/realtime.service";
import {
  WORKSPACE_REPOSITORY,
  type InvitationRow,
  type WorkspaceRepository,
} from "./workspace.repository";

const MANAGERS: readonly WorkspaceMember["role"][] = ["OWNER", "ADMIN"];

// RF-80 : une invitation reste valable sept jours ; une présence est « en
// ligne » tant que le dernier battement de cœur a moins de deux minutes.
const INVITATION_TTL_DAYS = 7;
const PRESENCE_ONLINE_MS = 2 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function invitationStatus(row: InvitationRow, now: Date): WorkspaceInvitation["status"] {
  if (row.acceptedAt !== null) return "ACCEPTED";
  if (row.revokedAt !== null) return "REVOKED";
  return row.expiresAt.getTime() <= now.getTime() ? "EXPIRED" : "PENDING";
}

// RF-80 : les règles de rôle vivent ici, jamais dans le client ni dans le
// contrôleur. Un non-membre reçoit 404, pour ne pas révéler l'existence de
// l'espace.
@Injectable()
export class WorkspacesService {
  constructor(
    @Inject(WORKSPACE_REPOSITORY) private readonly workspaces: WorkspaceRepository,
    @Inject(MAILER) private readonly mailer: Mailer,
    // RF-80 : la présence est poussée aux autres membres connectés.
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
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

  private async requireManager(auth: AuthContext, rawWorkspaceId: string): Promise<string> {
    const { workspaceId, role } = await this.requireMembership(auth, rawWorkspaceId);
    if (!MANAGERS.includes(role)) {
      throw new DomainError("workspace.forbidden");
    }
    return workspaceId;
  }

  private async requireTarget(workspaceId: string, rawUserId: string): Promise<WorkspaceMember> {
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

  // RF-80 : le client a besoin de savoir sur quel espace il écrit.
  async listWorkspaces(auth: AuthContext): Promise<WorkspaceListResponse> {
    const rows = await this.workspaces.listForUser(auth.userId);
    return workspaceListResponseSchema.parse({
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role,
        isCurrent: row.id === auth.workspaceId,
      })),
    });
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
    if (requesterRole === "ADMIN" && (target.role === "ADMIN" || parsed.data.role === "ADMIN")) {
      throw new DomainError("workspace.forbidden");
    }

    const updated = await this.workspaces.updateRole(workspaceId, target.userId, parsed.data.role);
    if (updated === undefined) {
      throw new DomainError("workspace.member_not_found");
    }
    return updated;
  }

  async removeMember(auth: AuthContext, rawWorkspaceId: string, rawUserId: string): Promise<void> {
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

  // Invitation par e-mail : le code en clair part par courriel, la base ne
  // garde que son empreinte. Un membre déjà présent est refusé (409).
  async inviteMember(
    auth: AuthContext,
    rawWorkspaceId: string,
    rawBody: unknown,
  ): Promise<WorkspaceInvitation> {
    const parsed = workspaceInvitationDraftSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const workspaceId = await this.requireManager(auth, rawWorkspaceId);
    if (await this.workspaces.memberExistsByEmail(workspaceId, parsed.data.email)) {
      throw new DomainError("workspace.member_exists");
    }

    const token = randomBytes(32).toString("base64url");
    const row = await this.workspaces.createInvitation({
      workspaceId,
      email: parsed.data.email,
      role: parsed.data.role,
      tokenHash: hashToken(token),
      invitedById: auth.userId,
      expiresAt: new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000),
    });

    const [workspaceName, inviterName] = await Promise.all([
      this.workspaces.workspaceName(workspaceId),
      this.workspaces.userName(auth.userId),
    ]);
    await this.mailer.sendWorkspaceInvitation({
      to: parsed.data.email,
      workspaceName: workspaceName ?? "Focus",
      inviterName: inviterName ?? "Un membre",
      role: parsed.data.role,
      token,
      expiresDays: INVITATION_TTL_DAYS,
    });

    return this.toInvitation(row);
  }

  // Code partageable : même durée de vie qu'une invitation par e-mail, mais
  // aucune adresse n'est visée. Le code en clair n'est rendu qu'ici, une fois ;
  // la base ne garde que son empreinte, la révocation reste possible.
  async createInviteCode(
    auth: AuthContext,
    rawWorkspaceId: string,
    rawBody: unknown,
  ): Promise<WorkspaceInviteCode> {
    const parsed = workspaceInviteCodeDraftSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const workspaceId = await this.requireManager(auth, rawWorkspaceId);
    const code = randomBytes(32).toString("base64url");
    const row = await this.workspaces.createInvitation({
      workspaceId,
      email: null,
      role: parsed.data.role,
      tokenHash: hashToken(code),
      invitedById: auth.userId,
      expiresAt: new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000),
    });
    return workspaceInviteCodeSchema.parse({ code, invitation: this.toInvitation(row) });
  }

  async listInvitations(
    auth: AuthContext,
    rawWorkspaceId: string,
  ): Promise<WorkspaceInvitationListResponse> {
    const workspaceId = await this.requireManager(auth, rawWorkspaceId);
    const now = new Date();
    return workspaceInvitationListResponseSchema.parse({
      items: (await this.workspaces.listInvitations(workspaceId)).map((row) =>
        this.toInvitation(row, now),
      ),
    });
  }

  async revokeInvitation(
    auth: AuthContext,
    rawWorkspaceId: string,
    rawInvitationId: string,
  ): Promise<void> {
    const workspaceId = await this.requireManager(auth, rawWorkspaceId);
    const invitationId = uuidSchema.safeParse(rawInvitationId);
    if (!invitationId.success) {
      throw new DomainError("workspace.invitation_not_found");
    }
    const revoked = await this.workspaces.revokeInvitation(workspaceId, invitationId.data);
    if (!revoked) {
      throw new DomainError("workspace.invitation_not_found");
    }
  }

  // Acceptation : pour une invitation par e-mail, l'adresse du compte connecté
  // doit être celle invitée ; un code partageable s'accepte avec n'importe quel
  // compte, puisque aucune adresse n'est visée. Le jeton reste à usage unique
  // et expire. Personne ne change de compte : on ajoute une adhésion.
  async acceptInvitation(auth: AuthContext, rawBody: unknown): Promise<WorkspaceMember> {
    const parsed = workspaceInvitationAcceptSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const invitation = await this.workspaces.findInvitationByTokenHash(
      hashToken(parsed.data.token),
    );
    if (invitation === undefined) {
      throw new DomainError("workspace.invitation_not_found");
    }
    if (invitation.revokedAt !== null || invitation.acceptedAt !== null) {
      throw new DomainError("workspace.invitation_not_found");
    }
    if (invitation.expiresAt.getTime() <= Date.now()) {
      throw new DomainError("workspace.invitation_expired");
    }

    if (invitation.email !== null) {
      const email = await this.workspaces.userEmail(auth.userId);
      if (email === undefined || email.toLowerCase() !== invitation.email.toLowerCase()) {
        throw new DomainError("workspace.invitation_email_mismatch");
      }
    }
    if (invitation.role === "OWNER") {
      // Une invitation ne peut pas fabriquer un second propriétaire.
      throw new DomainError("workspace.forbidden");
    }

    return this.workspaces.acceptInvitation(
      invitation.id,
      invitation.workspaceId,
      auth.userId,
      invitation.role,
    );
  }

  async heartbeat(auth: AuthContext, rawWorkspaceId: string): Promise<void> {
    const { workspaceId } = await this.requireMembership(auth, rawWorkspaceId);
    await this.workspaces.touchPresence(workspaceId, auth.userId);
    this.realtime?.publish(workspaceId, "presence.updated", auth.userId, auth.userId);
  }

  async listPresence(
    auth: AuthContext,
    rawWorkspaceId: string,
  ): Promise<WorkspacePresenceListResponse> {
    const { workspaceId } = await this.requireMembership(auth, rawWorkspaceId);
    const now = Date.now();
    return workspacePresenceListResponseSchema.parse({
      items: (await this.workspaces.listPresence(workspaceId)).map((row) => ({
        userId: row.userId,
        displayName: row.displayName,
        avatarUrl: row.avatarUrl,
        lastSeenAt: row.lastSeenAt.toISOString(),
        isOnline: now - row.lastSeenAt.getTime() < PRESENCE_ONLINE_MS,
      })),
    });
  }

  private toInvitation(row: InvitationRow, now = new Date()): WorkspaceInvitation {
    return {
      id: row.id,
      email: row.email,
      role: row.role === "OWNER" ? "ADMIN" : row.role,
      status: invitationStatus(row, now),
      expiresAt: row.expiresAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    };
  }
}
