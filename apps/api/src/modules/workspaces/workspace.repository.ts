import type { AssignableWorkspaceRole, WorkspaceMember } from "@focus/contracts";

// Port du module (N-1/N-2) : le service applique les règles de rôle, le
// repository ne connaît que PostgreSQL et le `workspaceId` déjà validé.
export const WORKSPACE_REPOSITORY = "WORKSPACE_REPOSITORY";

export interface WorkspaceRepository {
  roleOf(workspaceId: string, userId: string): Promise<WorkspaceMember["role"] | undefined>;
  listMembers(workspaceId: string): Promise<readonly WorkspaceMember[]>;
  findMember(workspaceId: string, userId: string): Promise<WorkspaceMember | undefined>;
  updateRole(
    workspaceId: string,
    userId: string,
    role: AssignableWorkspaceRole,
  ): Promise<WorkspaceMember | undefined>;
  removeMember(workspaceId: string, userId: string): Promise<boolean>;
}
