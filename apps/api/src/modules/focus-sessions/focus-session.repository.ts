import type { FocusSession } from "@focus/contracts";

export type FocusSessionDraft = {
  readonly userId: string;
  readonly taskId: string | null;
  readonly phase: string;
  readonly plannedSeconds: number;
};

export type FocusSessionPatch = {
  readonly actualSeconds?: number;
  readonly completed?: boolean;
  readonly endedAt?: string | null;
};

export interface FocusSessionRepository {
  create(draft: FocusSessionDraft): Promise<FocusSession>;
  findById(id: string, userId: string): Promise<FocusSession | null>;
  list(userId: string, taskId?: string): Promise<readonly FocusSession[]>;
  update(
    id: string,
    userId: string,
    patch: FocusSessionPatch,
  ): Promise<FocusSession | "not_found">;
  remove(id: string, userId: string): Promise<boolean>;
}

export const FOCUS_SESSION_REPOSITORY = "FOCUS_SESSION_REPOSITORY";
