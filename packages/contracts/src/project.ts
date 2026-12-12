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

// RF-80 : partage d'un projet. `MANAGER` invite, change les rôles, assigne les
// tâches et modifie le projet ; `CONTRIBUTOR` voit le projet et travaille sur
// ses tâches. Les comptes `OWNER` et `ADMIN` du workspace gèrent tous les
// projets sans figurer dans cette liste.
export const PROJECT_ROLES = ["MANAGER", "CONTRIBUTOR"] as const;
export const projectRoleSchema = z.enum(PROJECT_ROLES);
export type ProjectRole = z.output<typeof projectRoleSchema>;

export const projectMemberSchema = z.object({
  userId: uuidSchema,
  email: z.string().email(),
  displayName: z.string().min(1).max(80),
  avatarUrl: z.string().url().nullable(),
  role: projectRoleSchema,
  addedAt: isoDateTimeSchema,
});

export type ProjectMember = z.output<typeof projectMemberSchema>;

// `canManage` évite un second appel : l'écran n'affiche le formulaire de
// partage que si le compte courant gère ce projet.
export const projectMemberListResponseSchema = z.object({
  items: z.array(projectMemberSchema),
  canManage: z.boolean(),
});

export type ProjectMemberListResponse = z.output<typeof projectMemberListResponseSchema>;

export const projectMemberDraftSchema = z.object({
  // L'adresse est normalisée : le compte ciblé doit déjà être membre du
  // workspace, sinon il faut d'abord l'inviter à l'espace (RF-80).
  email: z.string().trim().toLowerCase().email(),
  role: projectRoleSchema.default("CONTRIBUTOR"),
});

export type ProjectMemberDraft = z.output<typeof projectMemberDraftSchema>;

export const projectMemberRoleUpdateSchema = z.object({
  role: projectRoleSchema,
});

export type ProjectMemberRoleUpdate = z.output<typeof projectMemberRoleUpdateSchema>;
