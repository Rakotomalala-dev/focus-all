import { Inject, Injectable } from "@nestjs/common";
import type { TaskComment } from "@focus/contracts";
import { PrismaService } from "../../database/prisma.service";
import { uuidV7 } from "../../common/uuid-v7";
import type { TaskCommentRepository } from "./task-comment.repository";

const COMMENT_SELECT = {
  id: true,
  taskId: true,
  authorId: true,
  body: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { displayName: true } },
} as const;

type CommentRow = {
  readonly id: string;
  readonly taskId: string;
  readonly authorId: string;
  readonly body: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly author: { readonly displayName: string };
};

function toComment(row: CommentRow): TaskComment {
  return {
    id: row.id,
    taskId: row.taskId,
    authorId: row.authorId,
    authorDisplayName: row.author.displayName,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class PrismaTaskCommentRepository implements TaskCommentRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async taskExists(taskId: string, workspaceId: string): Promise<boolean> {
    const row = await this.prisma.task.findFirst({
      where: { id: taskId, workspaceId, deletedAt: null },
      select: { id: true },
    });
    return row !== null;
  }

  async list(taskId: string, workspaceId: string): Promise<readonly TaskComment[]> {
    const rows = await this.prisma.taskComment.findMany({
      where: { taskId, workspaceId },
      orderBy: { createdAt: "asc" },
      select: COMMENT_SELECT,
    });
    return rows.map(toComment);
  }

  async create(
    taskId: string,
    workspaceId: string,
    authorId: string,
    body: string,
  ): Promise<TaskComment> {
    const row = await this.prisma.taskComment.create({
      data: { id: uuidV7(), taskId, workspaceId, authorId, body },
      select: COMMENT_SELECT,
    });
    return toComment(row);
  }

  async findAuthor(
    commentId: string,
    taskId: string,
    workspaceId: string,
  ): Promise<string | undefined> {
    const row = await this.prisma.taskComment.findFirst({
      where: { id: commentId, taskId, workspaceId },
      select: { authorId: true },
    });
    return row?.authorId;
  }

  async remove(commentId: string, taskId: string, workspaceId: string): Promise<boolean> {
    const deleted = await this.prisma.taskComment.deleteMany({
      where: { id: commentId, taskId, workspaceId },
    });
    return deleted.count > 0;
  }
}
