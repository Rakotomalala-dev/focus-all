import { z } from "zod";
import { workspaceRoleSchema } from "./auth";
import { isoDateTimeSchema, uuidSchema } from "./task";

// RF-80 : gestion des membres d'un workspace partagé. Le rôle `OWNER` n'est
// jamais attribué par l'API : il vient du propriétaire créé avec l'espace.
export const assignableWorkspaceRoleSchema = z.enum(["ADMIN", "MEMBER", "VIEWER"]);
export type AssignableWorkspaceRole = z.output<typeof assignableWorkspaceRoleSchema>;

export const workspaceMemberSchema = z.object({
  userId: uuidSchema,
  email: z.string().email(),
  displayName: z.string().min(1).max(80),
  avatarUrl: z.string().url().nullable(),
  role: workspaceRoleSchema,
  joinedAt: z.string().datetime(),
});

export type WorkspaceMember = z.output<typeof workspaceMemberSchema>;

export const workspaceMemberListResponseSchema = z.object({
  items: z.array(workspaceMemberSchema),
});

export type WorkspaceMemberListResponse = z.output<typeof workspaceMemberListResponseSchema>;

export const workspaceMemberRoleUpdateSchema = z.object({
  role: assignableWorkspaceRoleSchema,
});

export type WorkspaceMemberRoleUpdate = z.output<typeof workspaceMemberRoleUpdateSchema>;

// RF-80 : espaces auxquels l'utilisateur appartient. `isCurrent` désigne celui
// du jeton, donc celui que l'application affiche.
export const workspaceSummarySchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(120),
  role: workspaceRoleSchema,
  isCurrent: z.boolean(),
});

export type WorkspaceSummary = z.output<typeof workspaceSummarySchema>;

export const workspaceListResponseSchema = z.object({
  items: z.array(workspaceSummarySchema),
});

export type WorkspaceListResponse = z.output<typeof workspaceListResponseSchema>;

// RF-80 : invitation par e-mail ou par code partageable. Le jeton en clair ne
// vit que dans l'e-mail, ou n'est montré qu'une fois à l'inviteur pour un code ;
// l'API n'expose sinon que l'identifiant de l'invitation.
export const workspaceInvitationStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "REVOKED",
  "EXPIRED",
]);

export type WorkspaceInvitationStatus = z.output<typeof workspaceInvitationStatusSchema>;

export const workspaceInvitationSchema = z.object({
  id: uuidSchema,
  // `null` pour un code partageable : aucune adresse n'est visée.
  email: z.string().email().nullable(),
  role: assignableWorkspaceRoleSchema,
  status: workspaceInvitationStatusSchema,
  expiresAt: isoDateTimeSchema,
  createdAt: isoDateTimeSchema,
});

export type WorkspaceInvitation = z.output<typeof workspaceInvitationSchema>;

export const workspaceInvitationListResponseSchema = z.object({
  items: z.array(workspaceInvitationSchema),
});

export type WorkspaceInvitationListResponse = z.output<
  typeof workspaceInvitationListResponseSchema
>;

export const workspaceInvitationDraftSchema = z.object({
  // L'adresse est normalisée : une même personne ne reçoit pas deux invitations
  // pour la même casse différente.
  email: z.string().trim().toLowerCase().email(),
  role: assignableWorkspaceRoleSchema.default("MEMBER"),
});

export type WorkspaceInvitationDraft = z.output<typeof workspaceInvitationDraftSchema>;

// Code partageable : le gestionnaire choisit le rôle, le serveur rend le code
// une seule fois. Sept jours, usage unique.
export const workspaceInviteCodeDraftSchema = z.object({
  role: assignableWorkspaceRoleSchema.default("MEMBER"),
});

export type WorkspaceInviteCodeDraft = z.output<typeof workspaceInviteCodeDraftSchema>;

export const workspaceInviteCodeSchema = z.object({
  code: z.string().min(20).max(200),
  invitation: workspaceInvitationSchema,
});

export type WorkspaceInviteCode = z.output<typeof workspaceInviteCodeSchema>;

export const workspaceInvitationAcceptSchema = z.object({
  token: z.string().min(20).max(200),
});

export type WorkspaceInvitationAccept = z.output<typeof workspaceInvitationAcceptSchema>;

// RF-80 : présence légère. `isOnline` est calculé par le serveur à partir de
// `lastSeenAt` ; le client n'envoie qu'un battement de cœur.
export const workspacePresenceSchema = z.object({
  userId: uuidSchema,
  displayName: z.string().min(1).max(80),
  avatarUrl: z.string().url().nullable(),
  lastSeenAt: isoDateTimeSchema,
  isOnline: z.boolean(),
});

export type WorkspacePresence = z.output<typeof workspacePresenceSchema>;

export const workspacePresenceListResponseSchema = z.object({
  items: z.array(workspacePresenceSchema),
});

export type WorkspacePresenceListResponse = z.output<typeof workspacePresenceListResponseSchema>;
