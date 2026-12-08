import type { SavedViewDraftInput, SavedViewUpdate } from "@focus/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { savedViewRepository } from "../../../data/saved-views/saved-view-repository-instance";

const SAVED_VIEWS_KEY = ["saved-views"] as const;

export function useSavedViews() {
  return useQuery({
    queryKey: SAVED_VIEWS_KEY,
    queryFn: () => savedViewRepository.list(),
  });
}

export function useCreateSavedView() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: SavedViewDraftInput) => savedViewRepository.create(draft),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: SAVED_VIEWS_KEY });
    },
  });
}

export function useUpdateSavedView() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { readonly id: string; readonly patch: SavedViewUpdate }) =>
      savedViewRepository.update(id, patch),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: SAVED_VIEWS_KEY });
    },
  });
}

export function useDeleteSavedView() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => savedViewRepository.delete(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: SAVED_VIEWS_KEY });
    },
  });
}
