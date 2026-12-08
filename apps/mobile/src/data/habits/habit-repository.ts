import {
  habitDraftSchema,
  habitListResponseSchema,
  habitSummarySchema,
  habitUpdateSchema,
  type HabitDraftInput,
  type HabitListResponse,
  type HabitSummary,
  type HabitUpdate,
} from "@focus/contracts";
import type { HttpClient, HttpQuery } from "../http/client";

export const HABITS_PATH = "/habits";

export type HabitRepository = {
  readonly list: () => Promise<HabitListResponse>;
  readonly create: (draft: HabitDraftInput) => Promise<HabitSummary>;
  readonly update: (id: string, patch: HabitUpdate) => Promise<HabitSummary>;
  readonly remove: (id: string) => Promise<void>;
  /** Sans `date`, le serveur coche « aujourd'hui » dans le fuseau utilisateur. */
  readonly check: (id: string, date?: string) => Promise<HabitSummary>;
  readonly uncheck: (id: string, date?: string) => Promise<HabitSummary>;
};

const NO_CONTENT = { parse: (): void => undefined };

export function createHabitRepository(http: HttpClient): HabitRepository {
  return {
    list: () => http.get(HABITS_PATH, habitListResponseSchema),

    create: async (draft) => {
      const payload = habitDraftSchema.parse(draft);
      return http.post(HABITS_PATH, payload, habitSummarySchema);
    },

    update: async (id, patch) => {
      const payload = habitUpdateSchema.parse(patch);
      return http.patch(`${HABITS_PATH}/${id}`, payload, habitSummarySchema);
    },

    remove: (id) => http.delete(`${HABITS_PATH}/${id}`, NO_CONTENT),

    check: async (id, date) =>
      http.post(
        `${HABITS_PATH}/${id}/check`,
        date === undefined ? {} : { date },
        habitSummarySchema,
      ),

    uncheck: async (id, date) => {
      const query: HttpQuery = date === undefined ? {} : { date };
      return http.delete(`${HABITS_PATH}/${id}/check`, habitSummarySchema, query);
    },
  };
}
