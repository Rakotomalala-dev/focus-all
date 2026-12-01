import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { focusSessionRepository } from "../../../data/focus/focus-session-repository-instance";

// KEYS
const FOCUS_SESSION_LIST_KEY = ["focus-sessions", "list"] as const;
const FOCUS_SESSION_DETAIL_KEY = (id: string) => ["focus-sessions", "detail", id] as const;

// RF-40 : liste les sessions de concentration de l'utilisateur
export function useFocusSessionsList(taskId?: string) {
  return useQuery({
    queryKey: [...FOCUS_SESSION_LIST_KEY, taskId],
    queryFn: () => focusSessionRepository.list(taskId),
  });
}

// RF-40 : récupère une session par ID
export function useFocusSession(id: string) {
  return useQuery({
    queryKey: FOCUS_SESSION_DETAIL_KEY(id),
    queryFn: () => focusSessionRepository.findById(id),
  });
}

// RF-40 : démarre une nouvelle session
export function useCreateFocusSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: { plannedSeconds: number; phase?: "FOCUS" | "SHORT_BREAK" | "LONG_BREAK"; taskId?: string }) =>
      focusSessionRepository.create(draft),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FOCUS_SESSION_LIST_KEY });
    },
  });
}

// RF-40 : met à jour une session (actualSeconds, completed, endedAt)
export function useUpdateFocusSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      readonly id: string;
      readonly patch: {
        actualSeconds?: number;
        completed?: boolean;
        endedAt?: string | null;
      };
    }) => focusSessionRepository.update(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FOCUS_SESSION_LIST_KEY });
    },
  });
}

// RF-40 : supprime une session
export function useDeleteFocusSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => focusSessionRepository.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FOCUS_SESSION_LIST_KEY });
    },
  });
}
