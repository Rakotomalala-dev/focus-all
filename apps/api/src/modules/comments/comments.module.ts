import { Module } from "@nestjs/common";
import { WorkspacesModule } from "../workspaces/workspaces.module";
import { CommentsController } from "./comments.controller";
import { CommentsService } from "./comments.service";
import { PrismaTaskCommentRepository } from "./prisma-task-comment.repository";
import { TASK_COMMENT_REPOSITORY } from "./task-comment.repository";

@Module({
  // Le garde `VIEWER` et le port du workspace viennent de `WorkspacesModule`.
  imports: [WorkspacesModule],
  controllers: [CommentsController],
  providers: [
    CommentsService,
    { provide: TASK_COMMENT_REPOSITORY, useClass: PrismaTaskCommentRepository },
  ],
})
export class CommentsModule {}
