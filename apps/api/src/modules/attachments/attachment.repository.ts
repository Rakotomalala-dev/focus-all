import type { Attachment } from "@focus/contracts";

// RF-21 : métadonnées seules. Les octets passent par le port de stockage.
export type StoredAttachment = Attachment & {
  readonly storageKey: string;
};

export type NewAttachment = {
  readonly id: string;
  readonly workspaceId: string;
  readonly taskId: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly storageKey: string;
};

export interface AttachmentRepository {
  taskExists(workspaceId: string, taskId: string): Promise<boolean>;
  create(input: NewAttachment): Promise<StoredAttachment>;
  listByTask(workspaceId: string, taskId: string): Promise<readonly StoredAttachment[]>;
  find(workspaceId: string, id: string): Promise<StoredAttachment | null>;
  remove(workspaceId: string, id: string): Promise<boolean>;
  // RF-29 : clés des fichiers dont la tâche sera purgée définitivement (ou son
  // parent : la cascade du schéma supprime aussi les sous-tâches).
  storageKeysForPurgedTasks(
    cutoff: Date,
    workspaceId?: string,
  ): Promise<readonly string[]>;
}

export const ATTACHMENT_REPOSITORY = "ATTACHMENT_REPOSITORY";
