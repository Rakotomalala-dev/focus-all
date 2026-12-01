import {
  focusSessionDraftSchema,
  focusSessionListResponseSchema,
  focusSessionSchema,
  focusSessionUpdateSchema,
  type FocusSession,
  type FocusSessionDraftInput,
  type FocusSessionListResponse,
  type FocusSessionUpdate,
} from "@focus/contracts";
import type { HttpClient, HttpQuery } from "../http/client";

export const FOCUS_SESSIONS_PATH = "/focus-sessions";

export type FocusSessionPatchInput = Omit<FocusSessionUpdate, "endedAt"> & {
  readonly endedAt?: string | null;
};

export type FocusSessionRepository = {
  readonly list: (taskId?: string) => Promise<FocusSessionListResponse>;
  readonly findById: (id: string) => Promise<FocusSession>;
  readonly create: (draft: FocusSessionDraftInput) => Promise<FocusSession>;
  readonly update: (id: string, patch: FocusSessionPatchInput) => Promise<FocusSession>;
  readonly remove: (id: string) => Promise<void>;
};

const NO_CONTENT = { parse: (): void => undefined };

export function createFocusSessionRepository(http: HttpClient): FocusSessionRepository {
  return {
    list: async (taskId) => {
      const params: Record<string, string | number | boolean> = {};
      if (taskId !== undefined) params.taskId = taskId;
      return http.get(FOCUS_SESSIONS_PATH, focusSessionListResponseSchema, params as HttpQuery);
    },

    findById: (id) => http.get(`${FOCUS_SESSIONS_PATH}/${id}`, focusSessionSchema),

    create: async (draft) => {
      const payload = focusSessionDraftSchema.parse(draft);
      return http.post(FOCUS_SESSIONS_PATH, payload, focusSessionSchema);
    },

    update: async (id, patch) => {
      const payload = focusSessionUpdateSchema.parse(patch);
      return http.patch(`${FOCUS_SESSIONS_PATH}/${id}`, payload, focusSessionSchema);
    },

    remove: (id) => http.delete(`${FOCUS_SESSIONS_PATH}/${id}`, NO_CONTENT),
  };
}
