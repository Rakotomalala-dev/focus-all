import {
  taskCommentDraftSchema,
  taskCommentListResponseSchema,
  taskCommentSchema,
  type TaskComment,
} from "@focus/contracts";
import type { HttpClient } from "../http/client";

export type TaskCommentRepository = {
  readonly list: (taskId: string) => Promise<readonly TaskComment[]>;
  readonly create: (taskId: string, body: string) => Promise<TaskComment>;
  readonly remove: (taskId: string, commentId: string) => Promise<void>;
};

export function createTaskCommentRepository(http: HttpClient): TaskCommentRepository {
  return {
    list: async (taskId) => {
      const response = await http.get(
        `/tasks/${taskId}/comments`,
        taskCommentListResponseSchema,
      );
      return response.items;
    },
    create: (taskId, body) =>
      http.post(
        `/tasks/${taskId}/comments`,
        taskCommentDraftSchema.parse({ body }),
        taskCommentSchema,
      ),
    remove: (taskId, commentId) =>
      http.delete(`/tasks/${taskId}/comments/${commentId}`, {
        parse: (): void => undefined,
      }),
  };
}
