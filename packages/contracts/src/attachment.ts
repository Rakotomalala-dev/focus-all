import { z } from "zod";
import { isoDateTimeSchema, uuidSchema } from "./task";

// RF-21 : pièce jointe d'une tâche. Le transport est un JSON base64 plutôt
// qu'un multipart : aucun dépendance supplémentaire côté API ni mobile, et la
// taille reste bornée et vérifiable avant décodage (O8).

/** Taille maximale du fichier décodé. */
export const MAX_ATTACHMENT_BYTES = 2_000_000;
/** Base64 d'un fichier deux fois plus petit reste sous la limite HTTP. */
export const MAX_ATTACHMENT_BASE64_LENGTH = Math.ceil((MAX_ATTACHMENT_BYTES * 4) / 3) + 4;

const base64Schema = z
  .string()
  .min(4)
  .max(MAX_ATTACHMENT_BASE64_LENGTH)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, "Expected base64");

export const attachmentSchema = z.object({
  id: uuidSchema,
  taskId: uuidSchema,
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().int().min(0).max(MAX_ATTACHMENT_BYTES),
  createdAt: isoDateTimeSchema,
});

export type Attachment = z.output<typeof attachmentSchema>;

export const attachmentListResponseSchema = z.object({
  items: z.array(attachmentSchema),
});

export type AttachmentListResponse = z.output<typeof attachmentListResponseSchema>;

export const attachmentUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(100),
  contentBase64: base64Schema,
});

export type AttachmentUpload = z.output<typeof attachmentUploadSchema>;

// Le téléchargement renvoie le contenu avec ses métadonnées : le client garde
// le nom et le type, sans second appel.
export const attachmentContentSchema = z.object({
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
  contentBase64: z.string().min(4),
});

export type AttachmentContent = z.output<typeof attachmentContentSchema>;

/** Longueur décodée d'une chaîne base64, sans allouer le tampon. */
export function base64ByteLength(value: string): number {
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  return Math.floor((value.length * 3) / 4) - padding;
}
