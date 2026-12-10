import { z } from "zod";
import { workspaceRoleSchema } from "./auth";
import { uuidSchema } from "./task";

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
