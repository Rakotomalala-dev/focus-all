import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { HabitDraftInput, HabitUpdate } from "@focus/contracts";
import { habitRepository } from "../../../data/habits/habit-repository-instance";

// Une seule requête porte la liste et la progression : le serveur calcule les
// séries (RF-43), le client ne fait que les afficher.
const HABITS_QUERY_KEY = ["habits"] as const;

export function useHabits() {
  return useQuery({
    queryKey: HABITS_QUERY_KEY,
    queryFn: () => habitRepository.list(),
  });
}

export function useCreateHabitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: HabitDraftInput) => habitRepository.create(draft),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: HABITS_QUERY_KEY });
    },
  });
}

export function useCheckHabitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, date }: { readonly id: string; readonly date?: string }) =>
      date === undefined
        ? habitRepository.check(id)
        : habitRepository.check(id, date),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: HABITS_QUERY_KEY });
    },
  });
}

export function useUncheckHabitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, date }: { readonly id: string; readonly date?: string }) =>
      date === undefined
        ? habitRepository.uncheck(id)
        : habitRepository.uncheck(id, date),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: HABITS_QUERY_KEY });
    },
  });
}

export function useDeleteHabitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => habitRepository.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: HABITS_QUERY_KEY });
    },
  });
}

export type { HabitUpdate };
