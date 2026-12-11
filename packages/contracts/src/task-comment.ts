import { z } from "zod";
import { isoDateTimeSchema, uuidSchema } from "./task";

// RF-80 : commentaire d'une tâche partagée. Le corps reste court et sans
// format riche, pour que l'affichage soit identique sur mobile et sur le web.
export const MAX_COMMENT_LENGTH = 2_000;

export const taskCommentDraftSchema = z.object({
  body: z.string().trim().min(1).max(MAX_COMMENT_LENGTH),
});

export type TaskCommentDraft = z.output<typeof taskCommentDraftSchema>;

export const taskCommentSchema = z.object({
  id: uuidSchema,
  taskId: uuidSchema,
  authorId: uuidSchema,
  // Nom affichable de l'auteur, figé à la lecture : le client n'a pas à
  // croiser la liste des membres pour afficher un commentaire.
  authorDisplayName: z.string().min(1).max(80),
  body: z.string().min(1).max(MAX_COMMENT_LENGTH),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export type TaskComment = z.output<typeof taskCommentSchema>;

export const taskCommentListResponseSchema = z.object({
  items: z.array(taskCommentSchema),
});

export type TaskCommentListResponse = z.output<typeof taskCommentListResponseSchema>;
