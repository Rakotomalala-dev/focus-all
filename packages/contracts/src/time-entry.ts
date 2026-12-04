// TimeEntry contracts (RF-41 Suivi du temps)
// Chronomètre par tâche, saisie manuelle, correction d'une entrée,
// total par tâche/projet/jour. Une seule entrée active par utilisateur à la fois
// (contrainte serveur).

import { z } from "zod";
import { uuidSchema } from "./task";

export const TIME_ENTRY_SOURCES = ["TIMER", "MANUAL", "POMODORO"] as const;
export type TimeEntrySource = (typeof TIME_ENTRY_SOURCES)[number];

export const timeEntrySourceSchema = z.enum(TIME_ENTRY_SOURCES);

export const timeEntryDraftSchema = z.object({
  taskId: uuidSchema,
  startedAt: z.string().datetime({ offset: true }).optional(),
  endedAt: z.string().datetime({ offset: true }).optional(),
  durationSeconds: z.number().int().min(0).optional(),
  source: timeEntrySourceSchema.default("TIMER"),
});

export type TimeEntryDraftInput = z.input<typeof timeEntryDraftSchema>;
export type TimeEntryDraft = z.output<typeof timeEntryDraftSchema>;

export const timeEntryUpdateSchema = z.object({
  startedAt: z.string().datetime({ offset: true }).optional(),
  endedAt: z.string().datetime({ offset: true }).nullable().optional(),
  durationSeconds: z.number().int().min(0).optional(),
});

export type TimeEntryUpdate = z.output<typeof timeEntryUpdateSchema>;

export const timeEntrySchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  taskId: uuidSchema,
  startedAt: z.string().datetime({ offset: true }),
  endedAt: z.string().datetime({ offset: true }).nullable(),
  durationSeconds: z.number().int().min(0),
  source: timeEntrySourceSchema,
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});

export type TimeEntry = z.output<typeof timeEntrySchema>;

export const timeEntryListResponseSchema = z.object({
  items: z.array(timeEntrySchema),
  nextCursor: z.string().min(1).nullable(),
  totalSeconds: z.number().int().min(0).optional(),
});

export type TimeEntryListResponse = z.output<typeof timeEntryListResponseSchema>;

export const timeEntryTotalsSchema = z.object({
  totalSeconds: z.number().int().min(0),
  byTask: z.array(z.object({ taskId: uuidSchema, totalSeconds: z.number().int().min(0) })),
  byProject: z.array(z.object({ projectId: uuidSchema.nullable(), totalSeconds: z.number().int().min(0) })),
  byDay: z.array(z.object({ day: z.string(), totalSeconds: z.number().int().min(0) })),
});

export type TimeEntryTotals = z.output<typeof timeEntryTotalsSchema>;