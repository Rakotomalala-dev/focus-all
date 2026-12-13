import type { AssignableWorkspaceRole, WorkspaceMember } from "@focus/contracts";

// Port du module (N-1/N-2) : le service applique les règles de rôle, le
// repository ne connaît que PostgreSQL et le `workspaceId` déjà validé.
export const WORKSPACE_REPOSITORY = "WORKSPACE_REPOSITORY";

// Ligne de présence brute : `isOnline` est calculé par le service, qui seul
// connaît la fenêtre de fraîcheur.
export type PresenceRow = {
  readonly userId: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly lastSeenAt: Date;
};

// Invitation telle que stockée : l'empreinte du jeton reste interne.
export type InvitationRow = {
  readonly id: string;
  readonly workspaceId: string;
  // `null` pour un code partageable, qui ne vise aucune adresse.
  readonly email: string | null;
  readonly role: WorkspaceMember["role"];
  readonly expiresAt: Date;
  readonly acceptedAt: Date | null;
  readonly revokedAt: Date | null;
  readonly createdAt: Date;
};

export type InvitationDraft = {
  readonly workspaceId: string;
  readonly email: string | null;
  readonly role: AssignableWorkspaceRole;
  readonly tokenHash: string;
  readonly invitedById: string;
  readonly expiresAt: Date;
};

export interface WorkspaceRepository {
  // Espaces dont l'utilisateur est membre, avec son rôle.
  listForUser(
    userId: string,
  ): Promise<readonly { id: string; name: string; role: WorkspaceMember["role"] }[]>;
  roleOf(workspaceId: string, userId: string): Promise<WorkspaceMember["role"] | undefined>;
  listMembers(workspaceId: string): Promise<readonly WorkspaceMember[]>;
  findMember(workspaceId: string, userId: string): Promise<WorkspaceMember | undefined>;
  updateRole(
    workspaceId: string,
    userId: string,
    role: AssignableWorkspaceRole,
  ): Promise<WorkspaceMember | undefined>;
  removeMember(workspaceId: string, userId: string): Promise<boolean>;
  workspaceName(workspaceId: string): Promise<string | undefined>;
  userName(userId: string): Promise<string | undefined>;
  userEmail(userId: string): Promise<string | undefined>;
  // Un membre existant ne peut pas être invité une seconde fois.
  memberExistsByEmail(workspaceId: string, email: string): Promise<boolean>;
  createInvitation(draft: InvitationDraft): Promise<InvitationRow>;
  listInvitations(workspaceId: string): Promise<readonly InvitationRow[]>;
  revokeInvitation(workspaceId: string, invitationId: string): Promise<boolean>;
  findInvitationByTokenHash(tokenHash: string): Promise<InvitationRow | undefined>;
  acceptInvitation(
    invitationId: string,
    workspaceId: string,
    userId: string,
    role: AssignableWorkspaceRole,
  ): Promise<WorkspaceMember>;
  touchPresence(workspaceId: string, userId: string): Promise<void>;
  listPresence(workspaceId: string): Promise<readonly PresenceRow[]>;
}
