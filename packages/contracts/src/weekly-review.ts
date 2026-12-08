import { z } from "zod";
import { isoDateSchema } from "./task";

// RF-45 — bilan hebdomadaire : un récapitulatif en lecture seule sur la semaine
// de l'utilisateur (accompli, reporté, temps). Aucune table dédiée : tout est
// agrégé depuis les tâches, les rappels et les entrées de temps.

export const weeklyReviewQuerySchema = z.object({
  weekStart: isoDateSchema.optional(),
});

export type WeeklyReviewQuery = z.output<typeof weeklyReviewQuerySchema>;

export const weeklyReviewDaySchema = z.object({
  date: isoDateSchema,
  completedTasks: z.number().int().min(0),
  trackedSeconds: z.number().int().min(0),
});

export type WeeklyReviewDay = z.output<typeof weeklyReviewDaySchema>;

export const weeklyReviewSchema = z.object({
  weekStart: isoDateSchema,
  weekEnd: isoDateSchema,
  completedTasks: z.number().int().min(0),
  /** Rappels repoussés dans la semaine — la trace de « reporté » (RF-51). */
  postponedReminders: z.number().int().min(0),
  trackedSeconds: z.number().int().min(0),
  days: z.array(weeklyReviewDaySchema).length(7),
});

export type WeeklyReview = z.output<typeof weeklyReviewSchema>;
