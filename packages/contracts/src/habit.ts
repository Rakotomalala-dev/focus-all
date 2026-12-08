import { z } from "zod";
import type { WeekStart } from "./auth";
import { isoDateSchema, isoDateTimeSchema, uuidSchema } from "./task";

// RF-43 — Suivi des habitudes : nom, icône, fréquence (tous les jours, jours de
// semaine, N fois par semaine), une entrée par couple (habitude, date). Les
// séries et le taux de réussite sont calculés à la lecture : aucun compteur
// dénormalisé (doc 02 §5.5).

export const HABIT_FREQUENCIES = ["DAILY", "WEEKDAYS", "WEEKLY_TARGET"] as const;
export type HabitFrequency = (typeof HABIT_FREQUENCIES)[number];
export const habitFrequencySchema = z.enum(HABIT_FREQUENCIES);

export const MAX_HABIT_NAME_LENGTH = 80;
export const MAX_HABIT_ICON_LENGTH = 64;
/** Fenêtre du taux de réussite affiché (RF-43 : « sur 30 jours »). */
export const HABIT_RATE_DAYS = 30;
/** Une semaine compte 7 jours : borne haute d'un objectif hebdomadaire. */
export const MAX_WEEKLY_TARGET = 7;

const habitNameSchema = z.string().trim().min(1).max(MAX_HABIT_NAME_LENGTH);
const habitIconSchema = z.string().trim().min(1).max(MAX_HABIT_ICON_LENGTH);
const weeklyTargetSchema = z.number().int().min(1).max(MAX_WEEKLY_TARGET);

// `targetCount` n'a de sens que pour WEEKLY_TARGET : l'exiger là et l'interdire
// ailleurs évite deux sources de vérité contradictoires.
function refineFrequency(
  value: {
    readonly frequency: HabitFrequency;
    readonly targetCount?: number | undefined;
  },
  ctx: z.RefinementCtx,
): void {
  if (value.frequency === "WEEKLY_TARGET" && value.targetCount === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetCount"],
      message: "Required for WEEKLY_TARGET",
    });
  }
  if (value.frequency !== "WEEKLY_TARGET" && value.targetCount !== undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetCount"],
      message: "Only allowed for WEEKLY_TARGET",
    });
  }
}

export const habitDraftSchema = z
  .object({
    name: habitNameSchema,
    icon: habitIconSchema.optional(),
    frequency: habitFrequencySchema.default("DAILY"),
    targetCount: weeklyTargetSchema.optional(),
  })
  .superRefine(refineFrequency);

export type HabitDraftInput = z.input<typeof habitDraftSchema>;
export type HabitDraft = z.output<typeof habitDraftSchema>;

export const habitUpdateSchema = z
  .object({
    name: habitNameSchema.optional(),
    icon: habitIconSchema.nullable().optional(),
    frequency: habitFrequencySchema.optional(),
    targetCount: weeklyTargetSchema.nullable().optional(),
  })
  .strict();

export type HabitUpdate = z.output<typeof habitUpdateSchema>;

export const habitSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  name: habitNameSchema,
  icon: z.string().max(MAX_HABIT_ICON_LENGTH).nullable(),
  frequency: habitFrequencySchema,
  /** Toujours renseigné pour WEEKLY_TARGET, `null` sinon. */
  targetCount: weeklyTargetSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export type Habit = z.output<typeof habitSchema>;

// Une entrée par (habitude, date) : cocher deux fois la même date est
// idempotent côté serveur (contrainte d'unicité + upsert).
export const habitRateSchema = z.object({
  completed: z.number().int().min(0),
  expected: z.number().int().min(0),
  /** Entre 0 et 1, `null` quand la fenêtre ne contient aucun jour attendu. */
  rate: z.number().min(0).max(1).nullable(),
});

export type HabitRate = z.output<typeof habitRateSchema>;

// Ce que l'API renvoie pour la liste : l'habitude et sa progression calculée à
// la lecture (RF-43) — le client n'a jamais à recalculer les séries.
export const habitSummarySchema = habitSchema.extend({
  completedDates: z.array(isoDateSchema),
  streak: z.number().int().min(0),
  rate: habitRateSchema,
  checkedToday: z.boolean(),
});

export type HabitSummary = z.output<typeof habitSummarySchema>;

export const habitEntrySchema = z.object({
  habitId: uuidSchema,
  /** Jour civil dans le fuseau de l'utilisateur (ADR-017). */
  date: isoDateSchema,
  createdAt: isoDateTimeSchema,
});

export type HabitEntry = z.output<typeof habitEntrySchema>;

export const habitListResponseSchema = z.object({
  items: z.array(habitSummarySchema),
  nextCursor: z.string().min(1).nullable(),
});

export type HabitListResponse = z.output<typeof habitListResponseSchema>;

export const habitEntryListResponseSchema = z.object({
  items: z.array(habitEntrySchema),
});

export type HabitEntryListResponse = z.output<typeof habitEntryListResponseSchema>;

// `date` omise ⇒ le serveur prend « aujourd'hui » dans le fuseau de
// l'utilisateur : le client n'a pas à deviner le jour.
export const habitCheckSchema = z.object({
  date: isoDateSchema.optional(),
});

export type HabitCheck = z.output<typeof habitCheckSchema>;

// ——— Calculs de séries (purs, partagés API/mobile) ————————————————————

export type HabitFrequencyRule = {
  readonly frequency: HabitFrequency;
  readonly targetCount: number | null;
};

const DAY_MS = 86_400_000;
const MAX_DAILY_LOOKBACK = 3_660;
const MAX_WEEKLY_LOOKBACK = 520;

// « Aujourd'hui » est un jour civil dans le fuseau de l'utilisateur (ADR-017) :
// jamais celui du serveur ni celui du client.
export function habitTodayInTimeZone(timeZone: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function habitAddDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function weekdayIndex(date: string): number {
  return new Date(`${date}T00:00:00.000Z`).getUTCDay();
}

/** Vrai quand ce jour fait partie des jours attendus (hors objectif hebdo). */
export function habitExpectsDate(rule: HabitFrequencyRule, date: string): boolean {
  switch (rule.frequency) {
    case "DAILY":
      return true;
    case "WEEKDAYS": {
      const day = weekdayIndex(date);
      return day !== 0 && day !== 6;
    }
    case "WEEKLY_TARGET":
      return false;
  }
}

function previousExpectedDate(rule: HabitFrequencyRule, date: string): string | null {
  let cursor = habitAddDays(date, -1);
  for (let step = 0; step < MAX_DAILY_LOOKBACK; step += 1) {
    if (habitExpectsDate(rule, cursor)) return cursor;
    cursor = habitAddDays(cursor, -1);
  }
  return null;
}

/** Lundi (ou dimanche) de la semaine contenant `date`. */
export function weekStartOf(date: string, weekStartsOn: WeekStart = "MONDAY"): string {
  const anchor = weekStartsOn === "SUNDAY" ? 0 : 1;
  const offset = (weekdayIndex(date) - anchor + 7) % 7;
  return habitAddDays(date, -offset);
}

function dailyStreak(
  rule: HabitFrequencyRule,
  done: ReadonlySet<string>,
  today: string,
): number {
  // Aujourd'hui n'est pas encore « manqué » : quand il est attendu et pas
  // encore coché, la série s'évalue à partir du dernier jour attendu précédent.
  // Aucun autre trou n'est toléré.
  let cursor =
    habitExpectsDate(rule, today) && done.has(today)
      ? today
      : previousExpectedDate(rule, today);

  let streak = 0;
  while (cursor !== null && done.has(cursor)) {
    streak += 1;
    if (streak >= MAX_DAILY_LOOKBACK) break;
    cursor = previousExpectedDate(rule, cursor);
  }
  return streak;
}

function weeklyStreak(
  rule: HabitFrequencyRule,
  done: ReadonlySet<string>,
  today: string,
  weekStartsOn: WeekStart,
): number {
  const target = rule.targetCount ?? 1;
  const counts = new Map<string, number>();
  for (const date of done) {
    const week = weekStartOf(date, weekStartsOn);
    counts.set(week, (counts.get(week) ?? 0) + 1);
  }

  let cursor = weekStartOf(today, weekStartsOn);
  // La semaine en cours peut encore être complétée : elle ne casse pas la série.
  if ((counts.get(cursor) ?? 0) < target) {
    cursor = habitAddDays(cursor, -7);
  }

  let streak = 0;
  while ((counts.get(cursor) ?? 0) >= target) {
    streak += 1;
    if (streak >= MAX_WEEKLY_LOOKBACK) break;
    cursor = habitAddDays(cursor, -7);
  }
  return streak;
}

export type HabitStreakInput = {
  readonly habit: HabitFrequencyRule;
  readonly completedDates: Iterable<string>;
  readonly today: string;
  readonly weekStartsOn?: WeekStart;
};

/**
 * Série courante. En jours pour DAILY/WEEKDAYS (le week-end ne casse pas une
 * série en jours de semaine), en semaines pour WEEKLY_TARGET.
 */
export function computeHabitStreak({
  habit,
  completedDates,
  today,
  weekStartsOn = "MONDAY",
}: HabitStreakInput): number {
  const done = new Set(completedDates);
  return habit.frequency === "WEEKLY_TARGET"
    ? weeklyStreak(habit, done, today, weekStartsOn)
    : dailyStreak(habit, done, today);
}

export type HabitRateInput = {
  readonly habit: HabitFrequencyRule;
  readonly completedDates: Iterable<string>;
  readonly today: string;
  readonly days?: number;
};

/**
 * Taux de réussite sur les `days` derniers jours (30 par défaut).
 * WEEKLY_TARGET compare le total coché à `targetCount × days / 7`, arrondi.
 */
export function computeHabitRate({
  habit,
  completedDates,
  today,
  days = HABIT_RATE_DAYS,
}: HabitRateInput): HabitRate {
  const from = habitAddDays(today, -(days - 1));
  const unique = new Set(
    [...completedDates].filter((date) => date >= from && date <= today),
  );

  if (habit.frequency === "WEEKLY_TARGET") {
    const expected = Math.round((days * (habit.targetCount ?? 1)) / 7);
    return {
      completed: unique.size,
      expected,
      rate: expected === 0 ? null : Math.min(1, unique.size / expected),
    };
  }

  let expected = 0;
  let completed = 0;
  for (let index = 0; index < days; index += 1) {
    const date = habitAddDays(from, index);
    if (!habitExpectsDate(habit, date)) continue;
    expected += 1;
    if (unique.has(date)) completed += 1;
  }

  return {
    completed,
    expected,
    rate: expected === 0 ? null : completed / expected,
  };
}
