import type { SavedView, SavedViewDraft, SavedViewFilters } from "@focus/contracts";

export type SavedViewPatch = {
  readonly name?: string;
  readonly filters?: SavedViewFilters;
  readonly pinned?: boolean;
};

// Port du module : le service ne connaît pas Prisma (N-2). Toute lecture et
// toute écriture sont scopées par `workspaceId`, dérivé de la session (N-3).
export interface SavedViewRepository {
  list(workspaceId: string): Promise<readonly SavedView[]>;
  create(draft: SavedViewDraft, workspaceId: string): Promise<SavedView | "name_taken">;
  update(
    id: string,
    workspaceId: string,
    patch: SavedViewPatch,
  ): Promise<SavedView | "not_found" | "name_taken">;
  remove(id: string, workspaceId: string): Promise<boolean>;
}

export const SAVED_VIEW_REPOSITORY = "SAVED_VIEW_REPOSITORY";
