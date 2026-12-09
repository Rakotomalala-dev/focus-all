import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import {
  MAX_ATTACHMENT_BYTES,
  attachmentListResponseSchema,
  attachmentSchema,
  attachmentUploadSchema,
  base64ByteLength,
  uuidSchema,
  type Attachment,
  type AttachmentContent,
  type AttachmentListResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { uuidV7 } from "../../common/uuid-v7";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import { ATTACHMENT_REPOSITORY, type AttachmentRepository } from "./attachment.repository";
import { ATTACHMENT_STORAGE, type AttachmentStorage } from "./attachment.storage";

// RF-21 : pièces jointes d'une tâche. Tout est scopé par le workspace de la
// session : une pièce jointe d'un autre espace est indistinguable d'une
// pièce jointe absente (404).
@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);

  constructor(
    @Inject(ATTACHMENT_REPOSITORY) private readonly attachments: AttachmentRepository,
    @Inject(ATTACHMENT_STORAGE) private readonly storage: AttachmentStorage,
  ) {}

  async list(auth: AuthContext, rawTaskId: string): Promise<AttachmentListResponse> {
    const taskId = this.parseId(rawTaskId);
    if (!(await this.attachments.taskExists(auth.workspaceId, taskId))) {
      throw new DomainError("task.not_found");
    }
    const rows = await this.attachments.listByTask(auth.workspaceId, taskId);
    return attachmentListResponseSchema.parse({
      items: rows.map((row) => attachmentSchema.parse(row)),
    });
  }

  async upload(auth: AuthContext, rawTaskId: string, rawBody: unknown): Promise<Attachment> {
    const taskId = this.parseId(rawTaskId);
    const parsed = attachmentUploadSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    if (base64ByteLength(parsed.data.contentBase64) > MAX_ATTACHMENT_BYTES) {
      throw new DomainError("attachment.too_large", { maxBytes: MAX_ATTACHMENT_BYTES });
    }
    if (!(await this.attachments.taskExists(auth.workspaceId, taskId))) {
      throw new DomainError("task.not_found");
    }

    const content = Buffer.from(parsed.data.contentBase64, "base64");
    if (content.length === 0) {
      throw new DomainError("attachment.too_large", { maxBytes: MAX_ATTACHMENT_BYTES });
    }

    const id = uuidV7();
    const storageKey = `${auth.workspaceId}/${id}`;
    await this.storage.write(storageKey, content);
    try {
      const row = await this.attachments.create({
        id,
        workspaceId: auth.workspaceId,
        taskId,
        fileName: parsed.data.fileName,
        mimeType: parsed.data.mimeType,
        sizeBytes: content.length,
        storageKey,
      });
      return attachmentSchema.parse(row);
    } catch (error) {
      // La ligne n'existe pas : ne pas laisser un fichier orphelin sur disque.
      await this.storage.remove(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async download(auth: AuthContext, rawId: string): Promise<AttachmentContent> {
    const row = await this.find(auth, rawId);
    const content = await this.storage.read(row.storageKey);
    return {
      fileName: row.fileName,
      mimeType: row.mimeType,
      contentBase64: content.toString("base64"),
    };
  }

  async remove(auth: AuthContext, rawId: string): Promise<void> {
    const row = await this.find(auth, rawId);
    if (!(await this.attachments.remove(auth.workspaceId, row.id))) {
      throw new DomainError("attachment.not_found");
    }
    // L'échec de suppression du fichier est journalisé, pas renvoyé : la ligne
    // est déjà supprimée et un orphelin de stockage n'est pas une erreur client.
    await this.storage.remove(row.storageKey).catch((error: unknown) => {
      this.logger.warn(`Fichier non supprimé (${row.storageKey}): ${String(error)}`);
    });
  }

  private async find(auth: AuthContext, rawId: string) {
    const id = this.parseId(rawId);
    const row = await this.attachments.find(auth.workspaceId, id);
    if (row === null) {
      throw new DomainError("attachment.not_found");
    }
    return row;
  }

  private parseId(rawId: string): string {
    const parsed = uuidSchema.safeParse(rawId);
    if (!parsed.success) {
      throw new DomainError("attachment.not_found");
    }
    return parsed.data;
  }
}
