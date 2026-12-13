import type { WorkspaceInvitationDraft, WorkspaceInviteCodeDraft } from "@focus/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { switchWorkspace } from "../../../data/auth/auth-service";
import { taskCommentRepository } from "../../../data/comments/task-comment-repository-instance";
import { workspaceRepository } from "../../../data/workspaces/workspace-repository-instance";

export const WORKSPACE_KEY = ["workspaces", "list"] as const;

function membersKey(workspaceId: string) {
  return ["workspaces", "members", workspaceId] as const;
}

function invitationsKey(workspaceId: string) {
  return ["workspaces", "invitations", workspaceId] as const;
}

function commentsKey(taskId: string) {
  return ["tasks", "comments", taskId] as const;
}

export function useWorkspaces() {
  return useQuery({ queryKey: WORKSPACE_KEY, queryFn: () => workspaceRepository.list() });
}

export function useMembers(workspaceId: string | undefined) {
  return useQuery({
    queryKey: membersKey(workspaceId ?? "none"),
    queryFn: () => workspaceRepository.members(workspaceId ?? ""),
    enabled: workspaceId !== undefined,
  });
}

export function useInvitations(workspaceId: string | undefined, canManage: boolean) {
  return useQuery({
    queryKey: ["workspaces", "invitations", workspaceId ?? "none"],
    queryFn: () => workspaceRepository.invitations(workspaceId ?? ""),
    enabled: workspaceId !== undefined && canManage,
  });
}

export function useInviteMember(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: WorkspaceInvitationDraft) => {
      if (workspaceId === undefined) {
        return Promise.reject(new Error("workspace inconnu"));
      }
      return workspaceRepository.invite(workspaceId, draft);
    },
    onSuccess: async () => {
      if (workspaceId !== undefined) {
        await queryClient.invalidateQueries({ queryKey: invitationsKey(workspaceId) });
      }
    },
  });
}

// RF-80 : code partageable. La réponse porte le code en clair, une seule fois.
export function useCreateInviteCode(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: WorkspaceInviteCodeDraft) => {
      if (workspaceId === undefined) {
        return Promise.reject(new Error("workspace inconnu"));
      }
      return workspaceRepository.createInviteCode(workspaceId, draft);
    },
    onSuccess: async () => {
      if (workspaceId !== undefined) {
        await queryClient.invalidateQueries({ queryKey: invitationsKey(workspaceId) });
      }
    },
  });
}

export function useRevokeInvitation(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => {
      if (workspaceId === undefined) {
        return Promise.reject(new Error("workspace inconnu"));
      }
      return workspaceRepository.revokeInvitation(workspaceId, invitationId);
    },
    onSuccess: async () => {
      if (workspaceId !== undefined) {
        await queryClient.invalidateQueries({ queryKey: invitationsKey(workspaceId) });
      }
    },
  });
}

// Accepter une invitation change la liste des espaces : les deux caches
// correspondants sont invalidés, jamais rechargés par un refetch global.
export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => workspaceRepository.accept(token),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: WORKSPACE_KEY });
    },
  });
}

// RF-80 : bascule vers un espace partagé. Le cache global est vidé par le
// service d'auth, donc rien de l'ancien espace ne reste affiché.
export function useSwitchWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (workspaceId: string) => switchWorkspace(workspaceId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: WORKSPACE_KEY });
    },
  });
}

export function useTaskComments(taskId: string) {
  return useQuery({
    queryKey: commentsKey(taskId),
    queryFn: () => taskCommentRepository.list(taskId),
  });
}

export function useAddComment(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => taskCommentRepository.create(taskId, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: commentsKey(taskId) });
    },
  });
}

export function useRemoveComment(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => taskCommentRepository.remove(taskId, commentId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: commentsKey(taskId) });
    },
  });
}
