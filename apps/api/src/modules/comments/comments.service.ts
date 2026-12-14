import { BadRequestException, Inject, Injectable, Optional } from "@nestjs/common";
import {
  taskCommentDraftSchema,
  taskCommentListResponseSchema,
  uuidSchema,
  type TaskComment,
  type TaskCommentListResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import { RealtimeService } from "../realtime/realtime.service";
import { WORKSPACE_REPOSITORY, type WorkspaceRepository } from "../workspaces/workspace.repository";
import { TASK_COMMENT_REPOSITORY, type TaskCommentRepository } from "./task-comment.repository";

const MANAGERS: readonly string[] = ["OWNER", "ADMIN"];

// RF-80 : commentaires d'une tâche partagée. Un `VIEWER` lit les commentaires
// mais n'en écrit pas (le garde le refuse) ; l'auteur ou un gestionnaire peut
// supprimer un commentaire.
@Injectable()
export class CommentsService {
  constructor(
    @Inject(TASK_COMMENT_REPOSITORY) private readonly comments: TaskCommentRepository,
    @Inject(WORKSPACE_REPOSITORY) private readonly workspaces: WorkspaceRepository,
    // RF-80 : diffusion temps réel ; absente des tests unitaires du service.
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  private async requireTask(auth: AuthContext, rawTaskId: string): Promise<string> {
    const taskId = uuidSchema.safeParse(rawTaskId);
    if (!taskId.success || !(await this.comments.taskExists(taskId.data, auth.workspaceId))) {
      throw new DomainError("task.not_found");
    }
    return taskId.data;
  }

  async list(auth: AuthContext, rawTaskId: string): Promise<TaskCommentListResponse> {
    const taskId = await this.requireTask(auth, rawTaskId);
    return taskCommentListResponseSchema.parse({
      items: await this.comments.list(taskId, auth.workspaceId),
    });
  }

  async create(auth: AuthContext, rawTaskId: string, rawBody: unknown): Promise<TaskComment> {
    const parsed = taskCommentDraftSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const taskId = await this.requireTask(auth, rawTaskId);
    const created = await this.comments.create(
      taskId,
      auth.workspaceId,
      auth.userId,
      parsed.data.body,
    );
    this.realtime?.publish(auth.workspaceId, "comment.created", created.id, auth.userId);
    return created;
  }

  async remove(auth: AuthContext, rawTaskId: string, rawCommentId: string): Promise<void> {
    const taskId = await this.requireTask(auth, rawTaskId);
    const commentId = uuidSchema.safeParse(rawCommentId);
    if (!commentId.success) {
      throw new DomainError("task.comment_not_found");
    }

    const authorId = await this.comments.findAuthor(
      commentId.data,
      taskId,
      auth.workspaceId,
    );
    if (authorId === undefined) {
      throw new DomainError("task.comment_not_found");
    }
    if (authorId !== auth.userId) {
      const role = await this.workspaces.roleOf(auth.workspaceId, auth.userId);
      if (role === undefined || !MANAGERS.includes(role)) {
        throw new DomainError("workspace.forbidden");
      }
    }

    const removed = await this.comments.remove(commentId.data, taskId, auth.workspaceId);
    if (!removed) {
      throw new DomainError("task.comment_not_found");
    }
    this.realtime?.publish(auth.workspaceId, "comment.deleted", commentId.data, auth.userId);
  }
}
