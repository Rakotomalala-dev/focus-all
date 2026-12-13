import { Module } from "@nestjs/common";
import { AppConfigModule, APP_ENV } from "../../config/app-config.module";
import type { Env } from "../../config/env.schema";
import { DatabaseModule } from "../../database/database.module";
import { ATTACHMENT_REPOSITORY } from "./attachment.repository";
import {
  ATTACHMENT_STORAGE,
  DEFAULT_ATTACHMENT_DIR,
  LocalAttachmentStorage,
  type AttachmentStorage,
} from "./attachment.storage";
import { AttachmentCleanupService } from "./attachment-cleanup.service";
import { AttachmentsController } from "./attachments.controller";
import { AttachmentsService } from "./attachments.service";
import { CloudinaryAttachmentStorage, parseCloudinaryUrl } from "./cloudinary.storage";
import { PrismaAttachmentRepository } from "./prisma-attachment.repository";

// RF-21 : le port de stockage suit `ATTACHMENT_DRIVER`. `local` (défaut) écrit
// sur le disque de l'hôte ; `cloudinary` envoie les octets dans le stockage
// objet, ce qui rend les pièces jointes disponibles sur plusieurs instances.
function createStorage(env: Env): AttachmentStorage {
  if (env.ATTACHMENT_DRIVER === "cloudinary" && env.CLOUDINARY_URL !== undefined) {
    return new CloudinaryAttachmentStorage(parseCloudinaryUrl(env.CLOUDINARY_URL));
  }
  return new LocalAttachmentStorage(env.ATTACHMENT_DIR ?? DEFAULT_ATTACHMENT_DIR);
}

@Module({
  imports: [AppConfigModule, DatabaseModule],
  controllers: [AttachmentsController],
  providers: [
    AttachmentsService,
    AttachmentCleanupService,
    { provide: ATTACHMENT_REPOSITORY, useClass: PrismaAttachmentRepository },
    { provide: ATTACHMENT_STORAGE, useFactory: createStorage, inject: [APP_ENV] },
  ],
  // La purge de la corbeille supprime les fichiers avant les lignes (RF-29).
  exports: [AttachmentCleanupService],
})
export class AttachmentsModule {}
