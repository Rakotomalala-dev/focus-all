import { z } from "zod";
import { isoDateTimeSchema, uuidSchema } from "./task";

// Palette fermée de 12 teintes : chaque couleur est un token stable, jamais un
// code hexadécimal fourni par le client (doc 02, RF-10).
export const PROJECT_COLORS = [
  "slate",
  "gray",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "indigo",
  "violet",
  "pink",
  "brown",
] as const;

export const projectColorSchema = z.enum(PROJECT_COLORS);
export type ProjectColor = z.infer<typeof projectColorSchema>;

export const MAX_PROJECT_NAME_LENGTH = 80;
export const MAX_PROJECT_DESCRIPTION_LENGTH = 2_000;

export const projectNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_PROJECT_NAME_LENGTH);

export const projectDraftSchema = z.object({
  name: projectNameSchema,
  color: projectColorSchema.optional(),
  description: z.string().max(MAX_PROJECT_DESCRIPTION_LENGTH).optional(),
});

export type ProjectDraftInput = z.input<typeof projectDraftSchema>;
export type ProjectDraft = z.output<typeof projectDraftSchema>;

// `color` et `description` acceptent `null` : c'est la seule façon de les
// effacer, un champ omis signifiant « inchangé ».
export const projectUpdateSchema = z.object({
  name: projectNameSchema.optional(),
  color: projectColorSchema.nullable().optional(),
  description: z.string().max(MAX_PROJECT_DESCRIPTION_LENGTH).nullable().optional(),
  archived: z.boolean().optional(),
  version: z.number().int().nonnegative().optional(),
});

export type ProjectUpdate = z.output<typeof projectUpdateSchema>;

export const projectSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(MAX_PROJECT_NAME_LENGTH),
  color: projectColorSchema.nullable(),
  description: z.string().max(MAX_PROJECT_DESCRIPTION_LENGTH).nullable(),
  sortOrder: z.string().min(1),
  archivedAt: isoDateTimeSchema.nullable(),
  version: z.number().int().nonnegative(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export type Project = z.output<typeof projectSchema>;

export const projectListResponseSchema = z.object({
  items: z.array(projectSchema),
});

export type ProjectListResponse = z.output<typeof projectListResponseSchema>;

// RF-13 : sous-groupes nommés à l'intérieur d'un projet. Ils restent facultatifs
// (un projet sans section fonctionne comme avant) et ne créent pas de niveau
// hiérarchique supplémentaire : une tâche appartient à une seule section.
export const MAX_PROJECT_SECTION_NAME_LENGTH = 60;

export const projectSectionNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_PROJECT_SECTION_NAME_LENGTH);

export const projectSectionDraftSchema = z.object({
  name: projectSectionNameSchema,
});

export type ProjectSectionDraft = z.output<typeof projectSectionDraftSchema>;

// Le renommage est le seul champ modifiable : l'ordre suit la création.
export const projectSectionUpdateSchema = projectSectionDraftSchema;

export type ProjectSectionUpdate = z.output<typeof projectSectionUpdateSchema>;

export const projectSectionSchema = z.object({
  id: uuidSchema,
  projectId: uuidSchema,
  name: z.string().min(1).max(MAX_PROJECT_SECTION_NAME_LENGTH),
  sortOrder: z.string().min(1),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export type ProjectSection = z.output<typeof projectSectionSchema>;

export const projectSectionListResponseSchema = z.object({
  items: z.array(projectSectionSchema),
});

export type ProjectSectionListResponse = z.output<typeof projectSectionListResponseSchema>;
