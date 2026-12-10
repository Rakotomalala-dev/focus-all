import { Module } from "@nestjs/common";
import { PrismaWorkspaceRepository } from "./prisma-workspace.repository";
import { WORKSPACE_REPOSITORY } from "./workspace.repository";
import { WorkspacesController } from "./workspaces.controller";
import { WorkspaceWriteGuard } from "./workspace-write.guard";
import { WorkspacesService } from "./workspaces.service";

@Module({
  controllers: [WorkspacesController],
  providers: [
    WorkspacesService,
    WorkspaceWriteGuard,
    { provide: WORKSPACE_REPOSITORY, useClass: PrismaWorkspaceRepository },
  ],
  // Le guard est monté par d'autres contrôleurs (tâches) : il doit trouver le
  // port dans leur contexte d'injection.
  exports: [WorkspaceWriteGuard, WORKSPACE_REPOSITORY],
})
export class WorkspacesModule {}
