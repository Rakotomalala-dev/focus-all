import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { ATTACHMENT_REPOSITORY } from "./attachment.repository";
import { ATTACHMENT_STORAGE, DEFAULT_ATTACHMENT_DIR, LocalAttachmentStorage } from "./attachment.storage";
import { AttachmentsController } from "./attachments.controller";
import { AttachmentsService } from "./attachments.service";
import { PrismaAttachmentRepository } from "./prisma-attachment.repository";

@Module({
  imports: [DatabaseModule],
  controllers: [AttachmentsController],
  providers: [
    AttachmentsService,
    { provide: ATTACHMENT_REPOSITORY, useClass: PrismaAttachmentRepository },
    { provide: ATTACHMENT_STORAGE, useClass: LocalAttachmentStorage },
    // Le dossier est un point de configuration unique, remplaçable en test.
    { provide: "ATTACHMENT_DIR", useValue: process.env.ATTACHMENT_DIR ?? DEFAULT_ATTACHMENT_DIR },
  ],
})
export class AttachmentsModule {}
