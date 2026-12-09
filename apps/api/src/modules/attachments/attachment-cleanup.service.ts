import { Inject, Injectable, Logger } from "@nestjs/common";
import { ATTACHMENT_REPOSITORY, type AttachmentRepository } from "./attachment.repository";
import { ATTACHMENT_STORAGE, type AttachmentStorage } from "./attachment.storage";

// RF-21/RF-29 : les lignes `Attachment` tombent en cascade quand une tâche est
// purgée, mais les octets vivent hors PostgreSQL. Ce service supprime les
// fichiers AVANT la suppression des tâches, sinon la clé de stockage est perdue
// avec la ligne et le fichier reste orphelin pour toujours.
@Injectable()
export class AttachmentCleanupService {
  private readonly logger = new Logger(AttachmentCleanupService.name);

  constructor(
    @Inject(ATTACHMENT_REPOSITORY) private readonly attachments: AttachmentRepository,
    @Inject(ATTACHMENT_STORAGE) private readonly storage: AttachmentStorage,
  ) {}

  async removeForPurgedTasks(cutoff: Date, workspaceId?: string): Promise<number> {
    return this.removeKeys(await this.attachments.storageKeysForPurgedTasks(cutoff, workspaceId));
  }

  // RF-06 : même nettoyage quand un compte supprimé est purgé ; la cascade
  // emporte ses espaces, ses tâches et ses pièces jointes.
  async removeForPurgedAccounts(cutoff: Date): Promise<number> {
    return this.removeKeys(await this.attachments.storageKeysForPurgedAccounts(cutoff));
  }

  private async removeKeys(keys: readonly string[]): Promise<number> {

    let removed = 0;
    for (const key of keys) {
      try {
        await this.storage.remove(key);
        removed += 1;
      } catch (error) {
        // La purge de la corbeille continue : une ligne orpheline de stockage
        // est moins grave qu'une tâche non purgée.
        this.logger.warn(`Fichier non supprimé (${key}): ${String(error)}`);
      }
    }
    return removed;
  }
}
