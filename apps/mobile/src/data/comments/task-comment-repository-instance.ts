import { authenticatedHttp } from "../auth/auth-instance";
import { createTaskCommentRepository } from "./task-comment-repository";

export const taskCommentRepository = createTaskCommentRepository(authenticatedHttp);
