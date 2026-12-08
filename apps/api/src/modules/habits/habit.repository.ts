import type { Habit, HabitFrequency, WeekStart } from "@focus/contracts";

export type HabitDraft = {
  readonly userId: string;
  readonly name: string;
  readonly icon: string | null;
  readonly frequency: HabitFrequency;
  readonly targetCount: number | null;
};

export type HabitPatch = {
  readonly name?: string;
  readonly icon?: string | null;
  readonly frequency?: HabitFrequency;
  readonly targetCount?: number | null;
};

export type HabitEntryDate = {
  readonly habitId: string;
  /** Jour civil `YYYY-MM-DD`. */
  readonly date: string;
};

export type HabitUserContext = {
  readonly timezone: string;
  readonly weekStartsOn: WeekStart;
};

export interface HabitRepository {
  list(userId: string): Promise<readonly Habit[]>;
  findById(id: string, userId: string): Promise<Habit | null>;
  create(draft: HabitDraft): Promise<Habit>;
  update(
    id: string,
    userId: string,
    patch: HabitPatch,
  ): Promise<Habit | "not_found">;
  softDelete(id: string, userId: string): Promise<boolean>;
  /** Entrées de toutes les habitudes de l'utilisateur depuis `from` inclus. */
  listEntries(userId: string, from: string): Promise<readonly HabitEntryDate[]>;
  listEntriesForHabit(
    habitId: string,
    from: string,
  ): Promise<readonly string[]>;
  /** Coche idempotente : la clé primaire (habitId, date) garantit l'unicité. */
  upsertEntry(habitId: string, date: string): Promise<void>;
  removeEntry(habitId: string, date: string): Promise<void>;
  findUserContext(userId: string): Promise<HabitUserContext | null>;
}

export const HABIT_REPOSITORY = "HABIT_REPOSITORY";
