import { z } from "zod";
import {
  dueFilterSchema,
  isoDateTimeSchema,
  MAX_TASK_TAGS,
  taskPrioritySchema,
  taskSortSchema,
  taskStatusSchema,
  uuidSchema,
} from "./task";

// RF-14 — une vue sauvegardée est une combinaison de filtres nommée, réutilisable
// et épinglable. Elle ne stocke aucune tâche : uniquement les critères, rejoués
// tels quels sur `GET /tasks`, ce qui garde la liste et la vue cohérentes.

export const MAX_SAVED_VIEWS = 50;
export const MAX_SAVED_VIEW_NAME_LENGTH = 80;

export const savedViewNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_SAVED_VIEW_NAME_LENGTH);

// Sous-ensemble exact des filtres de la liste (RF-35) : la pagination et le
// curseur restent propres à chaque requête.
export const savedViewFiltersSchema = z.object({
  sort: taskSortSchema.optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  due: dueFilterSchema.optional(),
  projectId: uuidSchema.optional(),
  inbox: z.boolean().optional(),
  tagIds: z.array(uuidSchema).max(MAX_TASK_TAGS).optional(),
  q: z.string().trim().min(1).max(200).optional(),
  includeCompleted: z.boolean().optional(),
});

export type SavedViewFilters = z.output<typeof savedViewFiltersSchema>;

export const savedViewSchema = z.object({
  id: uuidSchema,
  name: savedViewNameSchema,
  filters: savedViewFiltersSchema,
  pinned: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export type SavedView = z.output<typeof savedViewSchema>;

export const savedViewDraftSchema = z.object({
  name: savedViewNameSchema,
  filters: savedViewFiltersSchema,
  pinned: z.boolean().default(false),
});

export type SavedViewDraft = z.output<typeof savedViewDraftSchema>;
export type SavedViewDraftInput = z.input<typeof savedViewDraftSchema>;

export const savedViewUpdateSchema = z.object({
  name: savedViewNameSchema.optional(),
  filters: savedViewFiltersSchema.optional(),
  pinned: z.boolean().optional(),
});

export type SavedViewUpdate = z.output<typeof savedViewUpdateSchema>;

export const savedViewListResponseSchema = z.object({
  items: z.array(savedViewSchema),
  nextCursor: z.string().min(1).nullable(),
});

export type SavedViewListResponse = z.output<typeof savedViewListResponseSchema>;
