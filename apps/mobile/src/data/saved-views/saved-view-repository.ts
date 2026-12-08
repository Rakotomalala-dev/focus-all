import {
  savedViewDraftSchema,
  savedViewListResponseSchema,
  savedViewSchema,
  savedViewUpdateSchema,
  type SavedView,
  type SavedViewDraftInput,
  type SavedViewUpdate,
} from "@focus/contracts";
import type { HttpClient } from "../http/client";

export const SAVED_VIEWS_PATH = "/saved-views";

export type SavedViewRepository = {
  readonly list: () => Promise<readonly SavedView[]>;
  readonly create: (draft: SavedViewDraftInput) => Promise<SavedView>;
  readonly update: (id: string, patch: SavedViewUpdate) => Promise<SavedView>;
  readonly delete: (id: string) => Promise<void>;
};

export function createSavedViewRepository(http: HttpClient): SavedViewRepository {
  return {
    list: async () => {
      const response = await http.get(SAVED_VIEWS_PATH, savedViewListResponseSchema);
      return response.items;
    },
    create: (draft) =>
      http.post(SAVED_VIEWS_PATH, savedViewDraftSchema.parse(draft), savedViewSchema),
    update: (id, patch) =>
      http.patch(`${SAVED_VIEWS_PATH}/${id}`, savedViewUpdateSchema.parse(patch), savedViewSchema),
    delete: (id) => http.delete(`${SAVED_VIEWS_PATH}/${id}`, { parse: (): void => undefined }),
  };
}
