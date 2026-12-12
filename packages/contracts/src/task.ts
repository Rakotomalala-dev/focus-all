import { z } from "zod";

// Statuts et priorités viennent du cahier des charges (doc 02, RF tâches).
// TS-3 : `as const` + `z.enum`, jamais d'`enum` TypeScript.
export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "DONE", "CANCELLED"] as const;
export const taskStatusSchema = z.enum(TASK_STATUSES);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

export const TASK_PRIORITIES = ["NONE", "LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const taskPrioritySchema = z.enum(TASK_PRIORITIES);
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

export const RECURRENCE_MODES = ["FIXED", "AFTER_COMPLETION"] as const;
export const recurrenceModeSchema = z.enum(RECURRENCE_MODES);
export type RecurrenceMode = z.infer<typeof recurrenceModeSchema>;

export const TASK_SORTS = ["MANUAL", "DUE_DATE", "PRIORITY", "CREATED_AT", "TITLE"] as const;
export const taskSortSchema = z.enum(TASK_SORTS);
export type TaskSort = z.infer<typeof taskSortSchema>;

export const DUE_FILTERS = ["OVERDUE", "TODAY", "NEXT_7_DAYS", "NONE"] as const;
export const dueFilterSchema = z.enum(DUE_FILTERS);
export type DueFilter = z.infer<typeof dueFilterSchema>;

export const MAX_TASK_TITLE_LENGTH = 500;
export const MAX_TASK_DESCRIPTION_LENGTH = 10_000;
export const MAX_TASK_TAGS = 20;
// RF-50 : cinq rappels au maximum par tâche, absolus et relatifs confondus.
export const MAX_TASK_REMINDERS = 5;
export const MAX_SUBTASKS = 50;
export const MAX_RECURRENCE_LENGTH = 400;
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

export const uuidSchema = z.string().uuid();
export const isoDateTimeSchema = z.string().datetime({ offset: true });
// Date civile (échéance) : pas d'heure, pas de fuseau — le fuseau de
// l'utilisateur est stocké à part (ADR-017).
export const isoDateSchema = z.string().date();
export const hhmmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:mm");
export const taskTitleSchema = z.string().trim().min(1).max(MAX_TASK_TITLE_LENGTH);

const optionalDescription = z.string().max(MAX_TASK_DESCRIPTION_LENGTH).optional();

// Entrée de création/édition : les champs optionnels sont ceux que le client
// peut omettre, les valeurs par défaut sont appliquées par le serveur.
export const taskDraftSchema = z.object({
  title: taskTitleSchema,
  description: optionalDescription,
  projectId: uuidSchema.optional(),
  // RF-13 : section du projet ; validée par le service (même projet).
  sectionId: uuidSchema.nullable().optional(),
  parentId: uuidSchema.optional(),
  dueDate: isoDateSchema.optional(),
  dueTime: hhmmSchema.optional(),
  startDate: isoDateSchema.optional(),
  priority: taskPrioritySchema.default("NONE"),
  tagIds: z.array(uuidSchema).max(MAX_TASK_TAGS).default([]),
  reminders: z.array(isoDateTimeSchema).max(MAX_TASK_REMINDERS).default([]),
  // RF-50 : décalages en minutes avant `dueDate`/`dueTime` (5, 15, 30, 60, 1440).
  reminderOffsets: z
    .array(z.number().int().min(0).max(20_160))
    .max(MAX_TASK_REMINDERS)
    .default([]),
  recurrenceRule: z.string().trim().min(1).max(MAX_RECURRENCE_LENGTH).optional(),
  recurrenceMode: recurrenceModeSchema.default("FIXED"),
  estimateMinutes: z.number().int().min(1).max(24 * 60).optional(),
});

export type TaskDraftInput = z.input<typeof taskDraftSchema>;
export type TaskDraft = z.output<typeof taskDraftSchema>;

// Entité telle que renvoyée par l'API : `version` sert au contrôle optimiste
// (If-Match / 409 CONFLICT_VERSION), `sortOrder` au réordonnancement manuel.
// Le workspace d'appartenance reste interne au serveur (N-3/N-7) : il n'est
// ni utile au client ni exposable, donc il n'apparaît pas dans le contrat.
export const taskSchema = taskDraftSchema.extend({
  id: uuidSchema,
  // Toujours présente en lecture, `null` quand la tâche n'est dans aucune section.
  // La valeur par défaut couvre les producteurs qui omettent le champ (jeux de
  // test, tâches créées avant la migration des sections).
  sectionId: uuidSchema.nullable().default(null),
  // RF-80 : membre du workspace chargé de la tâche, ou `null` si personne.
  // Optionnel pour ne pas casser les producteurs qui n'ont pas encore le champ.
  assigneeId: uuidSchema.nullable().optional(),
  // RF-80 : auteur de la tâche. Un membre ordinaire d'un workspace partagé ne
  // voit dans l'Inbox que ses propres tâches ; le champ reste interne au
  // journal de sync, qui ne le transporte pas.
  createdBy: uuidSchema.nullable().optional(),
  status: taskStatusSchema,
  completedAt: isoDateTimeSchema.nullable(),
  // RF-31 : une tâche épinglée apparaît dans Aujourd'hui même sans échéance.
  pinned: z.boolean(),
  sortOrder: z.string().min(1),
  version: z.number().int().nonnegative(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export type Task = z.output<typeof taskSchema>;

// Pagination par curseur (N-9) : jamais d'`offset`.
export const pageQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export type PageQuery = z.output<typeof pageQuerySchema>;

const csvUuids = z.preprocess(
  (value) =>
    typeof value === "string"
      ? value
          .split(",")
          .map((part) => part.trim())
          .filter((part) => part.length > 0)
      : value,
  z.array(uuidSchema).max(MAX_TASK_TAGS).optional(),
);

const booleanQuery = z.preprocess(
  (value) => (value === "true" ? true : value === "false" ? false : value),
  z.boolean().optional(),
);

export const taskListQuerySchema = pageQuerySchema.extend({
  sort: taskSortSchema.default("MANUAL"),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  projectId: uuidSchema.optional(),
  inbox: booleanQuery,
  parentId: uuidSchema.optional(),
  tagIds: csvUuids,
  due: dueFilterSchema.optional(),
  q: z.string().trim().min(1).max(200).optional(),
  includeCompleted: booleanQuery,
});

export type TaskListQuery = z.output<typeof taskListQuerySchema>;

// Mise à jour partielle (PATCH) : tous les champs sont optionnels, y compris
// `version` qui peut venir de l'en-tête `If-Match` à la place du corps.
export const taskUpdateSchema = z.object({
  title: taskTitleSchema.optional(),
  description: z.string().max(MAX_TASK_DESCRIPTION_LENGTH).nullable().optional(),
  // `null` replace la tâche dans l'Inbox ; omis, le projet ne change pas.
  projectId: uuidSchema.nullable().optional(),
  sectionId: uuidSchema.nullable().optional(),
  // RF-80 : `null` retire l'assignation ; omis, l'assignation ne change pas.
  assigneeId: uuidSchema.nullable().optional(),
  parentId: uuidSchema.nullable().optional(),
  dueDate: isoDateSchema.nullable().optional(),
  dueTime: hhmmSchema.nullable().optional(),
  startDate: isoDateSchema.nullable().optional(),
  priority: taskPrioritySchema.optional(),
  tagIds: z.array(uuidSchema).max(MAX_TASK_TAGS).optional(),
  reminders: z.array(isoDateTimeSchema).max(MAX_TASK_REMINDERS).optional(),
  reminderOffsets: z
    .array(z.number().int().min(0).max(20_160))
    .max(MAX_TASK_REMINDERS)
    .optional(),
  recurrenceRule: z.string().trim().min(1).max(MAX_RECURRENCE_LENGTH).nullable().optional(),
  recurrenceMode: recurrenceModeSchema.optional(),
  estimateMinutes: z.number().int().min(1).max(24 * 60).nullable().optional(),
  status: taskStatusSchema.optional(),
  // Épingle ou dépingle la tâche (RF-31).
  pinned: z.boolean().optional(),
  // Version attendue par le client : contrôle optimiste (409 CONFLICT_VERSION).
  version: z.number().int().nonnegative().optional(),
});

export type TaskUpdate = z.output<typeof taskUpdateSchema>;

// Suppression : la version attendue peut venir de `?version=` ou d'`If-Match`.
export const versionQuerySchema = z.object({
  version: z.coerce.number().int().nonnegative().optional(),
});

export type VersionQuery = z.output<typeof versionQuerySchema>;

export const taskOrderSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(500),
});

export type TaskOrder = z.output<typeof taskOrderSchema>;

export const projectOrderSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(500),
});

export type ProjectOrder = z.output<typeof projectOrderSchema>;

export const inboxEmptySchema = z.object({
  projectId: uuidSchema,
});

export type InboxEmpty = z.output<typeof inboxEmptySchema>;

// Enveloppe de liste : `nextCursor` vaut `null` en fin de parcours, jamais `""`.
export const taskListResponseSchema = z.object({
  items: z.array(taskSchema),
  nextCursor: z.string().min(1).nullable(),
  total: z.number().int().nonnegative().optional(),
});

export type TaskListResponse = z.output<typeof taskListResponseSchema>;

// RF-30 : actions groupées sur une sélection. Le lot est borné à 100 tâches pour
// garder une requête courte et un retour immédiat côté interface.
export const MAX_BULK_TASKS = 100;

export const TASK_BULK_ACTIONS = ["COMPLETE", "STATUS", "PRIORITY", "MOVE", "DELETE"] as const;
export const taskBulkActionSchema = z.enum(TASK_BULK_ACTIONS);
export type TaskBulkAction = z.infer<typeof taskBulkActionSchema>;

const bulkIds = z.array(uuidSchema).min(1).max(MAX_BULK_TASKS);

// Union discriminée : chaque action porte exactement la valeur qu'elle attend,
// donc une priorité oubliée est rejetée avant d'atteindre le service.
export const taskBulkSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("COMPLETE"), ids: bulkIds }),
  z.object({ action: z.literal("STATUS"), ids: bulkIds, status: taskStatusSchema }),
  z.object({ action: z.literal("PRIORITY"), ids: bulkIds, priority: taskPrioritySchema }),
  z.object({ action: z.literal("MOVE"), ids: bulkIds, projectId: uuidSchema.nullable() }),
  z.object({ action: z.literal("DELETE"), ids: bulkIds }),
]);

export type TaskBulk = z.output<typeof taskBulkSchema>;

export const taskBulkResultSchema = z.object({
  updated: z.number().int().nonnegative(),
});

export type TaskBulkResult = z.output<typeof taskBulkResultSchema>;
