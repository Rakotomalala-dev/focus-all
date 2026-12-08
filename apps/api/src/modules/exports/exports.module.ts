import { Module } from "@nestjs/common";
import { AppConfigModule } from "../../config/app-config.module";
import { AuthModule } from "../auth/auth.module";
import { RemindersModule } from "../reminders/reminders.module";
import { ExportController } from "./export.controller";
import { EXPORT_STORE, PrismaExportStore } from "./export.repository";
import { ExportService } from "./export.service";
import { ExportWorker } from "./export.worker";
import { ImportController } from "./import.controller";
import { IMPORT_REPOSITORY } from "./import.repository";
import { ImportService } from "./import.service";
import { PrismaImportRepository } from "./prisma-import.repository";

@Module({
  imports: [AppConfigModule, AuthModule, RemindersModule],
  controllers: [ExportController, ImportController],
  providers: [
    ExportService,
    ExportWorker,
    ImportService,
    { provide: EXPORT_STORE, useClass: PrismaExportStore },
    { provide: IMPORT_REPOSITORY, useClass: PrismaImportRepository },
  ],
})
export class ExportsModule {}
