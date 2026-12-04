import {
  timeEntryDraftSchema,
  timeEntryListResponseSchema,
  timeEntrySchema,
  timeEntryUpdateSchema,
  type TimeEntry,
  type TimeEntryDraftInput,
  type TimeEntryListResponse,
  type TimeEntryUpdate,
} from "@focus/contracts";
import type { HttpClient, HttpQuery } from "../http/client";

export const TIME_ENTRIES_PATH = "/time-entries";

export type TimeEntryPatchInput = TimeEntryUpdate;

export type TimeEntryRepository = {
  readonly list: (taskId?: string) => Promise<TimeEntryListResponse>;
  readonly findById: (id: string) => Promise<TimeEntry>;
  readonly startTimer: (draft: TimeEntryDraftInput) => Promise<TimeEntry>;
  readonly stopTimer: (id: string) => Promise<TimeEntry>;
  readonly createManual: (draft: TimeEntryDraftInput) => Promise<TimeEntry>;
  readonly update: (id: string, patch: TimeEntryPatchInput) => Promise<TimeEntry>;
  readonly remove: (id: string) => Promise<void>;
  readonly findActive: () => Promise<TimeEntry | null>;
};

const NO_CONTENT = { parse: (): void => undefined };

export function createTimeEntryRepository(http: HttpClient): TimeEntryRepository {
  return {
    list: async (taskId) => {
      const params: Record<string, string | number | boolean> = {};
      if (taskId !== undefined) params.taskId = taskId;
      return http.get(TIME_ENTRIES_PATH, timeEntryListResponseSchema, params as HttpQuery);
    },

    findById: (id) => http.get(`${TIME_ENTRIES_PATH}/${id}`, timeEntrySchema),

    startTimer: async (draft) => {
      const payload = timeEntryDraftSchema.parse(draft);
      return http.post(`${TIME_ENTRIES_PATH}/start`, payload, timeEntrySchema);
    },

    stopTimer: (id) => http.post(`${TIME_ENTRIES_PATH}/stop/${id}`, {}, timeEntrySchema),

    createManual: async (draft) => {
      const payload = timeEntryDraftSchema.parse(draft);
      return http.post(`${TIME_ENTRIES_PATH}/manual`, payload, timeEntrySchema);
    },

    update: async (id, patch) => {
      const payload = timeEntryUpdateSchema.parse(patch);
      return http.patch(`${TIME_ENTRIES_PATH}/${id}`, payload, timeEntrySchema);
    },

    remove: (id) => http.delete(`${TIME_ENTRIES_PATH}/${id}`, NO_CONTENT),

    findActive: async () => {
      try {
        return await http.get(`${TIME_ENTRIES_PATH}/active`, timeEntrySchema);
      } catch {
        return null;
      }
    },
  };
}
