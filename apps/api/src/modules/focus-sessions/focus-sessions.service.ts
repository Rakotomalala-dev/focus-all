import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  focusSessionDraftSchema,
  focusSessionUpdateSchema,
  uuidSchema,
  type FocusSession,
  type FocusSessionListResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import type { TaskRepository } from "../tasks/task.repository";
import { TASK_REPOSITORY } from "../tasks/task.repository";
import type {
  FocusSessionPatch,
  FocusSessionRepository,
} from "./focus-session.repository";
import { FOCUS_SESSION_REPOSITORY } from "./focus-session.repository";

@Injectable()
export class FocusSessionsService {
  constructor(
    @Inject(FOCUS_SESSION_REPOSITORY)
    private readonly sessions: FocusSessionRepository,
    @Inject(TASK_REPOSITORY) private readonly tasks: TaskRepository,
  ) {}

  async list(
    auth: AuthContext,
    taskId?: string,
  ): Promise<FocusSessionListResponse> {
    if (taskId !== undefined) {
      const parsed = uuidSchema.safeParse(taskId);
      if (!parsed.success) {
        throw new DomainError("request.invalid_field", { field: "taskId" });
      }
    }
    const items = await this.sessions.list(auth.userId, taskId);
    return { items: [...items], nextCursor: null };
  }

  async start(
    auth: AuthContext,
    rawBody: unknown,
  ): Promise<FocusSession> {
    const parsed = focusSessionDraftSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const draft = parsed.data;

    if (draft.taskId !== undefined) {
      const task = await this.tasks.findById(draft.taskId, auth.workspaceId);
      if (task === undefined) {
        throw new DomainError("task.not_found");
      }
    }

    return this.sessions.create({
      userId: auth.userId,
      taskId: draft.taskId ?? null,
      phase: draft.phase,
      plannedSeconds: draft.plannedSeconds,
    });
  }

  async update(
    auth: AuthContext,
    rawId: string,
    rawBody: unknown,
  ): Promise<FocusSession> {
    const id = this.parseId(rawId);
    const parsed = focusSessionUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const data = parsed.data;
    const patch: FocusSessionPatch = {
      ...(data.actualSeconds === undefined
        ? {}
        : { actualSeconds: data.actualSeconds }),
      ...(data.completed === undefined ? {} : { completed: data.completed }),
      ...(data.endedAt === undefined ? {} : { endedAt: data.endedAt }),
    };
    const result = await this.sessions.update(id, auth.userId, patch);
    if (result === "not_found") {
      throw new DomainError("focus_session.not_found");
    }
    return result;
  }

  async remove(auth: AuthContext, rawId: string): Promise<void> {
    const removed = await this.sessions.remove(
      this.parseId(rawId),
      auth.userId,
    );
    if (!removed) {
      throw new DomainError("focus_session.not_found");
    }
  }

  private parseId(rawId: string): string {
    const parsed = uuidSchema.safeParse(rawId);
    if (!parsed.success) {
      throw new DomainError("request.invalid_field", { field: "id" });
    }
    return parsed.data;
  }
}
