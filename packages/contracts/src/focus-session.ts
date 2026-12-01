// FocusSession contracts (RF-40 Pomodoro)
// Source de vérité : minuteur = startedAt + plannedSeconds + phase
// Jamais stocker setInterval comme source de vérité.

import { z } from "zod";
import { uuidSchema } from "./task";

export const FOCUS_PHASES = ["FOCUS", "SHORT_BREAK", "LONG_BREAK"] as const;
export type FocusPhase = (typeof FOCUS_PHASES)[number];

export const focusPhaseSchema = z.enum(FOCUS_PHASES);

export const focusSessionDraftSchema = z.object({
  taskId: uuidSchema.optional(),
  phase: focusPhaseSchema.default("FOCUS"),
  plannedSeconds: z.number().int().min(1).max(86400),
});

export type FocusSessionDraftInput = z.input<typeof focusSessionDraftSchema>;
export type FocusSessionDraft = z.output<typeof focusSessionDraftSchema>;

export const focusSessionUpdateSchema = z.object({
  actualSeconds: z.number().int().min(0).optional(),
  completed: z.boolean().optional(),
  endedAt: z.string().datetime({ offset: true }).optional(),
});

export type FocusSessionUpdate = z.output<typeof focusSessionUpdateSchema>;

export const focusSessionSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  taskId: uuidSchema.nullable(),
  phase: focusPhaseSchema,
  plannedSeconds: z.number().int().min(1),
  actualSeconds: z.number().int().min(0),
  startedAt: z.string().datetime({ offset: true }),
  endedAt: z.string().datetime({ offset: true }).nullable(),
  completed: z.boolean(),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});

export type FocusSession = z.output<typeof focusSessionSchema>;

export const focusSessionListResponseSchema = z.object({
  items: z.array(focusSessionSchema),
  nextCursor: z.string().min(1).nullable(),
});

export type FocusSessionListResponse = z.output<typeof focusSessionListResponseSchema>;