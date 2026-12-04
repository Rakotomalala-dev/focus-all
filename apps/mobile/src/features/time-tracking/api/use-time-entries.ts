import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { timeEntryRepository } from "../../../data/time-tracking/time-entry-repository-instance";

// KEYS
const TIME_ENTRIES_LIST_KEY = ["time-entries", "list"] as const;
// Racine des entrées de temps : les mutations invalident aussi `active`, sinon
// l'écran ne bascule pas entre « arrêté » et « en cours » (ADR-007).
const TIME_ENTRIES_QUERY_KEY = ["time-entries"] as const;
const TIME_ENTRIES_DETAIL_KEY = (id: string) => ["time-entries", "detail", id] as const;

// RF-41 : liste les entrées de temps de l'utilisateur
export function useTimeEntriesList(taskId?: string) {
  return useQuery({
    queryKey: [...TIME_ENTRIES_LIST_KEY, taskId],
    queryFn: () => timeEntryRepository.list(taskId),
  });
}

// RF-41 : récupère une entrée par ID
export function useTimeEntry(id: string) {
  return useQuery({
    queryKey: TIME_ENTRIES_DETAIL_KEY(id),
    queryFn: () => timeEntryRepository.findById(id),
  });
}

// RF-41 : démarre un minuteur
export function useStartTimerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: {
      taskId: string;
      startedAt?: string;
      source?: "TIMER" | "MANUAL" | "POMODORO";
    }) => timeEntryRepository.startTimer(draft),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TIME_ENTRIES_QUERY_KEY });
    },
  });
}

// RF-41 : arrête un minuteur
export function useStopTimerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => timeEntryRepository.stopTimer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TIME_ENTRIES_QUERY_KEY });
    },
  });
}

// RF-41 : crée une entrée manuelle
export function useCreateManualMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: {
      taskId: string;
      startedAt: string;
      source?: "TIMER" | "MANUAL" | "POMODORO";
      durationSeconds?: number;
    }) => timeEntryRepository.createManual(draft),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TIME_ENTRIES_QUERY_KEY });
    },
  });
}

// RF-41 : met à jour une entrée
export function useUpdateTimerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      readonly id: string;
      readonly patch: {
        startedAt?: string;
        endedAt?: string;
        durationSeconds?: number;
      };
    }) => timeEntryRepository.update(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TIME_ENTRIES_QUERY_KEY });
    },
  });
}

// RF-41 : supprime une entrée
export function useDeleteTimerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => timeEntryRepository.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TIME_ENTRIES_QUERY_KEY });
    },
  });
}

// RF-41 : trouve une entrée active
export function useTimeEntryActive() {
  return useQuery({
    queryKey: ["time-entries", "active"],
    queryFn: () => timeEntryRepository.findActive(),
  });
}