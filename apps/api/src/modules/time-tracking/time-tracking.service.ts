import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  timeEntryDraftSchema,
  timeEntryUpdateSchema,
  uuidSchema,
  type TimeEntry,
  type TimeEntryListResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import type { TaskRepository } from "../tasks/task.repository";
import { TASK_REPOSITORY } from "../tasks/task.repository";
import type {
  TimeEntryPatch,
  TimeEntryRepository,
} from "./time-entry.repository";
import { TIME_ENTRY_REPOSITORY } from "./time-entry.repository";

@Injectable()
export class TimeTrackingService {
  constructor(
    @Inject(TIME_ENTRY_REPOSITORY)
    private readonly entries: TimeEntryRepository,
    @Inject(TASK_REPOSITORY) private readonly tasks: TaskRepository,
  ) {}

  async list(
    auth: AuthContext,
    taskId?: string,
  ): Promise<TimeEntryListResponse> {
    if (taskId !== undefined) {
      const parsed = uuidSchema.safeParse(taskId);
      if (!parsed.success) {
        throw new DomainError("request.invalid_field", { field: "taskId" });
      }
    }
    const items = await this.entries.list(auth.userId, taskId);
    return { items: [...items], nextCursor: null };
  }

  async startTimer(
    auth: AuthContext,
    rawBody: unknown,
  ): Promise<TimeEntry> {
    // Une seule entrée active par utilisateur à la fois
    const active = await this.entries.findActiveByUser(auth.userId);
    if (active !== null) {
      throw new DomainError("time_entry.already_active");
    }

    const parsed = timeEntryDraftSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const draft = parsed.data;

    // Vérifier que la tâche existe
    const task = await this.tasks.findById(draft.taskId, auth.workspaceId);
    if (task === undefined) {
      throw new DomainError("task.not_found");
    }

    return this.entries.create({
      userId: auth.userId,
      taskId: draft.taskId,
      startedAt: new Date(draft.startedAt ?? new Date()),
      endedAt: null,
      durationSeconds: 0,
      source: draft.source,
    });
  }

  async stopTimer(
    auth: AuthContext,
    rawId: string,
  ): Promise<TimeEntry> {
    const id = this.parseId(rawId);
    const entry = await this.entries.findById(id, auth.userId);
    if (entry === null) {
      throw new DomainError("time_entry.not_found");
    }
    if (entry.endedAt !== null) {
      throw new DomainError("time_entry.already_stopped");
    }

    const endedAt = new Date();
    const durationSeconds = Math.round(
      (endedAt.getTime() - new Date(entry.startedAt).getTime()) / 1000,
    );

    const result = await this.entries.update(id, auth.userId, {
      endedAt,
      durationSeconds,
    });
    if (result === "not_found") {
      throw new DomainError("time_entry.not_found");
    }
    return result;
  }

  async createManual(
    auth: AuthContext,
    rawBody: unknown,
  ): Promise<TimeEntry> {
    const parsed = timeEntryDraftSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const draft = parsed.data;

    const task = await this.tasks.findById(draft.taskId, auth.workspaceId);
    if (task === undefined) {
      throw new DomainError("task.not_found");
    }

    const startedAt =
      draft.startedAt !== undefined ? new Date(draft.startedAt) : new Date();
    const endedAt =
      draft.endedAt !== undefined ? new Date(draft.endedAt) : null;
    const durationSeconds =
      draft.durationSeconds ??
      (endedAt !== null
        ? Math.round((endedAt.getTime() - startedAt.getTime()) / 1000)
        : 0);

    return this.entries.create({
      userId: auth.userId,
      taskId: draft.taskId,
      startedAt,
      endedAt,
      durationSeconds,
      source: "MANUAL",
    });
  }

  async update(
    auth: AuthContext,
    rawId: string,
    rawBody: unknown,
  ): Promise<TimeEntry> {
    const id = this.parseId(rawId);
    const parsed = timeEntryUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const data = parsed.data;
    const patch: TimeEntryPatch = {
      ...(data.startedAt === undefined
        ? {}
        : { startedAt: new Date(data.startedAt) }),
      ...(data.endedAt === undefined
        ? {}
        : { endedAt: data.endedAt === null ? null : new Date(data.endedAt) }),
      ...(data.durationSeconds === undefined
        ? {}
        : { durationSeconds: data.durationSeconds }),
    };
    const result = await this.entries.update(id, auth.userId, patch);
    if (result === "not_found") {
      throw new DomainError("time_entry.not_found");
    }
    return result;
  }

  async remove(auth: AuthContext, rawId: string): Promise<void> {
    const removed = await this.entries.remove(
      this.parseId(rawId),
      auth.userId,
    );
    if (!removed) {
      throw new DomainError("time_entry.not_found");
    }
  }

  async findActive(auth: AuthContext): Promise<TimeEntry | null> {
    return this.entries.findActiveByUser(auth.userId);
  }

  private parseId(rawId: string): string {
    const parsed = uuidSchema.safeParse(rawId);
    if (!parsed.success) {
      throw new DomainError("request.invalid_field", { field: "id" });
    }
    return parsed.data;
  }
}