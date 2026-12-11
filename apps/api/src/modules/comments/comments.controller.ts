import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import type { TaskComment, TaskCommentListResponse } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { WorkspaceWriteGuard } from "../workspaces/workspace-write.guard";
import { CommentsService } from "./comments.service";

// RF-80 : sous-ressource d'une tâche, comme les pièces jointes.
@Controller("tasks")
@UseGuards(WorkspaceWriteGuard)
export class CommentsController {
  constructor(@Inject(CommentsService) private readonly comments: CommentsService) {}

  @Get(":id/comments")
  list(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
  ): Promise<TaskCommentListResponse> {
    return this.comments.list(auth, id);
  }

  @Post(":id/comments")
  @HttpCode(201)
  create(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<TaskComment> {
    return this.comments.create(auth, id, body);
  }

  @Delete(":id/comments/:commentId")
  @HttpCode(204)
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param("id") id: string,
    @Param("commentId") commentId: string,
  ): Promise<void> {
    return this.comments.remove(auth, id, commentId);
  }
}
