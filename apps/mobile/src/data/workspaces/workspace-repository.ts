import {
  workspaceInvitationDraftSchema,
  workspaceInvitationListResponseSchema,
  workspaceInvitationSchema,
  workspaceInviteCodeDraftSchema,
  workspaceInviteCodeSchema,
  workspaceListResponseSchema,
  workspaceMemberListResponseSchema,
  workspaceMemberSchema,
  type WorkspaceInvitation,
  type WorkspaceInvitationDraft,
  type WorkspaceInviteCode,
  type WorkspaceInviteCodeDraft,
  type WorkspaceMember,
  type WorkspaceSummary,
} from "@focus/contracts";
import type { HttpClient } from "../http/client";

// RF-80 : tout passe par l'API, aucun état dupliqué côté client (ADR-007).
export type WorkspaceRepository = {
  readonly list: () => Promise<readonly WorkspaceSummary[]>;
  readonly members: (workspaceId: string) => Promise<readonly WorkspaceMember[]>;
  readonly invitations: (workspaceId: string) => Promise<readonly WorkspaceInvitation[]>;
  readonly invite: (
    workspaceId: string,
    draft: WorkspaceInvitationDraft,
  ) => Promise<WorkspaceInvitation>;
  readonly revokeInvitation: (workspaceId: string, invitationId: string) => Promise<void>;
  readonly createInviteCode: (
    workspaceId: string,
    draft: WorkspaceInviteCodeDraft,
  ) => Promise<WorkspaceInviteCode>;
  readonly accept: (token: string) => Promise<WorkspaceMember>;
};

export function createWorkspaceRepository(http: HttpClient): WorkspaceRepository {
  return {
    list: async () => {
      const response = await http.get("/workspaces", workspaceListResponseSchema);
      return response.items;
    },
    members: async (workspaceId) => {
      const response = await http.get(
        `/workspaces/${workspaceId}/members`,
        workspaceMemberListResponseSchema,
      );
      return response.items;
    },
    invitations: async (workspaceId) => {
      const response = await http.get(
        `/workspaces/${workspaceId}/invitations`,
        workspaceInvitationListResponseSchema,
      );
      return response.items;
    },
    invite: (workspaceId, draft) =>
      http.post(
        `/workspaces/${workspaceId}/invitations`,
        workspaceInvitationDraftSchema.parse(draft),
        workspaceInvitationSchema,
      ),
    revokeInvitation: (workspaceId, invitationId) =>
      http.delete(`/workspaces/${workspaceId}/invitations/${invitationId}`, {
        parse: (): void => undefined,
      }),
    createInviteCode: (workspaceId, draft) =>
      http.post(
        `/workspaces/${workspaceId}/invite-code`,
        workspaceInviteCodeDraftSchema.parse(draft),
        workspaceInviteCodeSchema,
      ),
    accept: (token) =>
      http.post("/workspaces/invitations/accept", { token }, workspaceMemberSchema),
  };
}
