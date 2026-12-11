import type { TaskComment } from "@focus/contracts";

// Port du module : aucune connaissance de HTTP, tout est scopé par workspace.
export const TASK_COMMENT_REPOSITORY = "TASK_COMMENT_REPOSITORY";

export interface TaskCommentRepository {
  // La tâche doit vivre dans le workspace de la session, sinon 404.
  taskExists(taskId: string, workspaceId: string): Promise<boolean>;
  list(taskId: string, workspaceId: string): Promise<readonly TaskComment[]>;
  create(
    taskId: string,
    workspaceId: string,
    authorId: string,
    body: string,
  ): Promise<TaskComment>;
  findAuthor(commentId: string, taskId: string, workspaceId: string): Promise<string | undefined>;
  remove(commentId: string, taskId: string, workspaceId: string): Promise<boolean>;
}
