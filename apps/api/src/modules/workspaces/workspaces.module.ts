import { Module } from "@nestjs/common";
import { PrismaWorkspaceRepository } from "./prisma-workspace.repository";
import { WORKSPACE_REPOSITORY } from "./workspace.repository";
import { WorkspacesController } from "./workspaces.controller";
import { WorkspacesService } from "./workspaces.service";

@Module({
  controllers: [WorkspacesController],
  providers: [
    WorkspacesService,
    { provide: WORKSPACE_REPOSITORY, useClass: PrismaWorkspaceRepository },
  ],
})
export class WorkspacesModule {}
