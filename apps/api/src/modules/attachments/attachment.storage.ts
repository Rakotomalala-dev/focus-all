import { Inject, Injectable } from "@nestjs/common";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Port de stockage binaire (RF-21). L'implémentation livrée écrit sur le disque
// local : suffisante pour un déploiement mono-hôte et pour les tests, sans
// dépendance S3 (O8). Un adaptateur S3 remplacera ce provider sans toucher au
// service. `ATTACHMENT_DIR` permet de choisir le dossier ; défaut : tmp système.
export const ATTACHMENT_STORAGE = Symbol("ATTACHMENT_STORAGE");

export type AttachmentStorage = {
  readonly write: (key: string, content: Buffer) => Promise<void>;
  readonly read: (key: string) => Promise<Buffer>;
  readonly remove: (key: string) => Promise<void>;
};

@Injectable()
export class LocalAttachmentStorage implements AttachmentStorage {
  private readonly root: string;

  constructor(@Inject("ATTACHMENT_DIR") root: string) {
    this.root = root;
  }

  async write(key: string, content: Buffer): Promise<void> {
    const target = this.pathOf(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }

  async read(key: string): Promise<Buffer> {
    return readFile(this.pathOf(key));
  }

  async remove(key: string): Promise<void> {
    // `force` : supprimer deux fois (ou une ligne sans fichier) ne casse pas le
    // DELETE de la pièce jointe.
    await rm(this.pathOf(key), { force: true });
  }

  // Les clés sont construites par le service (`workspaceId/attachmentId`) : une
  // clé venue du client ne peut pas sortir du dossier (pas de `..`).
  private pathOf(key: string): string {
    const segments = key.split("/").filter((segment) => segment.length > 0 && segment !== "." && segment !== "..");
    return join(this.root, ...segments);
  }
}

export const DEFAULT_ATTACHMENT_DIR = join(tmpdir(), "focus-attachments");
