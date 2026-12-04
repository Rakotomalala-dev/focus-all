import type { TimeEntry } from "@focus/contracts";

export type TimeEntryDraft = {
  readonly userId: string;
  readonly taskId: string | null;
  readonly startedAt: Date;
  readonly endedAt: Date | null;
  readonly durationSeconds: number;
  readonly source: string;
};

export type TimeEntryPatch = {
  readonly startedAt?: Date;
  readonly endedAt?: Date | null;
  readonly durationSeconds?: number;
};

export interface TimeEntryRepository {
  create(draft: TimeEntryDraft): Promise<TimeEntry>;
  findById(id: string, userId: string): Promise<TimeEntry | null>;
  list(userId: string, taskId?: string): Promise<readonly TimeEntry[]>;
  update(
    id: string,
    userId: string,
    patch: TimeEntryPatch,
  ): Promise<TimeEntry | "not_found">;
  remove(id: string, userId: string): Promise<boolean>;
  findActiveByUser(userId: string): Promise<TimeEntry | null>;
}

export const TIME_ENTRY_REPOSITORY = "TIME_ENTRY_REPOSITORY";