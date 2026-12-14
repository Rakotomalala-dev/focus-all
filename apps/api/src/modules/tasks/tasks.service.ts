import { BadRequestException, Inject, Injectable, Optional } from "@nestjs/common";
import {
  MAX_SUBTASKS,
  inboxEmptySchema,
  taskBulkSchema,
  taskDraftSchema,
  taskListQuerySchema,
  taskOrderSchema,
  taskUpdateSchema,
  uuidSchema,
  versionQuerySchema,
  type RecurrenceMode,
  type Task,
  type TaskBulkResult,
  type TaskDraft,
  type TaskListResponse,
  type TaskUpdate,
  type TrashResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { localDateIn } from "../../common/local-date";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import { ProjectsService } from "../projects/projects.service";
import { PROJECT_REPOSITORY, type ProjectRepository } from "../projects/project.repository";
import { RealtimeService } from "../realtime/realtime.service";
import { RemindersService } from "../reminders/reminders.service";
import { TAG_REPOSITORY, type TagRepository } from "../tags/tag.repository";
import {
  WORKSPACE_REPOSITORY,
  type WorkspaceRepository,
} from "../workspaces/workspace.repository";
import { assertRecurrenceRule, nextOccurrence } from "./recurrence";
import { cursorOf, type MutationResult, type TaskCursor, type TaskFilters, type TaskPatch, type TaskRepository, type TaskScope } from "./task.repository";
import { TASK_REPOSITORY } from "./task.repository";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseIfMatch(ifMatch: string | undefined): number | undefined {
  if (ifMatch === undefined) {
    return undefined;
  }
  const match = /^(?:W\/)?"?([0-9]+)"?$/.exec(ifMatch.trim());
  if (match === null) {
    throw new DomainError("request.invalid_field", { field: "If-Match" });
  }
  return Number(match[1]);
}

type VersionSource = "payload" | "if-match";

type ExpectedVersion = {
  readonly version: number;
  readonly source: VersionSource;
};

function resolveExpectedVersion(
  fromPayload: number | undefined,
  ifMatch: string | undefined,
): ExpectedVersion {
  if (fromPayload !== undefined) {
    return { version: fromPayload, source: "payload" };
  }
  const fromHeader = parseIfMatch(ifMatch);
  if (fromHeader !== undefined) {
    return { version: fromHeader, source: "if-match" };
  }
  throw new DomainError("request.missing_version");
}

function decodeCursor(cursor: string, sort: string): TaskCursor {
  const invalid = new DomainError("request.invalid_cursor");

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw invalid;
  }
  if (!isRecord(decoded)) {
    throw invalid;
  }

  const parsedId = uuidSchema.safeParse(decoded.id);
  if (
    decoded.sort !== sort ||
    (decoded.value !== null && typeof decoded.value !== "string") ||
    !parsedId.success
  ) {
    throw invalid;
  }

  return { sort: sort as TaskCursor["sort"], value: decoded.value, id: parsedId.data };
}

function encodeCursor(task: Task, sort: TaskCursor["sort"]): string {
  return Buffer.from(JSON.stringify(cursorOf(task, sort)), "utf8").toString("base64url");
}

@Injectable()
export class TasksService {
  constructor(
    @Inject(TASK_REPOSITORY) private readonly tasks: TaskRepository,
    @Inject(TAG_REPOSITORY) private readonly tags: TagRepository,
    @Inject(PROJECT_REPOSITORY) private readonly projects: ProjectRepository,
    @Inject(RemindersService) private readonly reminders: RemindersService,
    // RF-80 : vérifier que l'assigné est bien membre de l'espace.
    @Inject(WORKSPACE_REPOSITORY) private readonly workspaces: WorkspaceRepository,
    // RF-80 : l'accès aux tâches d'un projet suit l'accès au projet partagé.
    @Inject(ProjectsService) private readonly projectAccess: ProjectsService,
    // RF-80 : diffusion temps réel ; absente des tests unitaires du service.
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  // Portée d'un membre ordinaire : ses projets partagés + ses propres tâches
  // d'Inbox. Les gestionnaires et les lecteurs du workspace gardent la vue
  // complète.
  private async scopeOf(auth: AuthContext): Promise<TaskScope | undefined> {
    const role = await this.workspaces.roleOf(auth.workspaceId, auth.userId);
    if (role !== "MEMBER") {
      return undefined;
    }
    return {
      projectIds: await this.projects.listMemberProjectIds(auth.workspaceId, auth.userId),
      actorId: auth.userId,
    };
  }

  private isOwnInboxTask(auth: AuthContext, task: Task): boolean {
    return task.projectId === undefined &&
      (task.createdBy === auth.userId || task.assigneeId === auth.userId);
  }

  // Un membre ordinaire ne lit que ce que le partage couvre : 404, jamais 403,
  // pour ne pas révéler l'existence d'un projet non partagé.
  private async assertReadable(auth: AuthContext, task: Task): Promise<void> {
    const scope = await this.scopeOf(auth);
    if (scope === undefined) {
      return;
    }
    if (task.projectId === undefined ? !this.isOwnInboxTask(auth, task) : !scope.projectIds.includes(task.projectId)) {
      throw new DomainError("task.not_found");
    }
  }

  // Chargement pour une écriture : une seule résolution de portée par requête.
  private async loadForWrite(auth: AuthContext, rawId: string): Promise<Task> {
    const id = this.parseId(rawId);
    const task = await this.tasks.findById(id, auth.workspaceId);
    if (task === undefined) {
      throw new DomainError("task.not_found");
    }
    const scope = await this.scopeOf(auth);
    if (scope !== undefined) {
      if (task.projectId === undefined) {
        if (!this.isOwnInboxTask(auth, task)) {
          throw new DomainError("task.not_found");
        }
      } else if (!scope.projectIds.includes(task.projectId)) {
        throw new DomainError("task.not_found");
      }
    } else if (task.projectId !== undefined) {
      try {
        await this.projectAccess.requireProjectAccess(auth, task.projectId, "contribute");
      } catch {
        throw new DomainError("task.not_found");
      }
    }
    return task;
  }

  async create(auth: AuthContext, rawBody: unknown): Promise<Task> {
    const parsed = taskDraftSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const draft = await this.validateDraft(auth, parsed.data);
    // Créer dans un projet partagé exige d'y contribuer.
    if (draft.projectId !== undefined) {
      await this.projectAccess.requireProjectAccess(auth, draft.projectId, "contribute");
    }
    const task = await this.tasks.create(draft, auth.workspaceId, { actorId: auth.userId });
    // RF-50 : les rappels de la nouvelle tâche sont planifiés immédiatement.
    await this.reminders.scheduleTask(task, {
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });
    this.realtime?.publish(auth.workspaceId, "task.created", task.id, auth.userId);
    return task;
  }

  private async validateDraft(auth: AuthContext, draft: TaskDraft): Promise<TaskDraft> {
    await this.validateTags(auth, draft.tagIds);
    if (draft.recurrenceRule !== undefined) {
      assertRecurrenceRule(draft.recurrenceRule);
    }

    let projectId = draft.projectId;
    let dueDate = draft.dueDate;
    let dueTime = draft.dueTime;

    if (draft.parentId !== undefined) {
      const parent = await this.tasks.findById(draft.parentId, auth.workspaceId);
      if (parent === undefined || parent.parentId !== undefined) {
        throw new DomainError("task.parent_invalid");
      }
      if (draft.dueDate !== undefined) {
        throw new DomainError("task.subtask_due_date");
      }
      const children = await this.tasks.list(
        { parentId: parent.id, includeCompleted: true },
        auth.workspaceId,
        { limit: MAX_SUBTASKS + 1 },
        "MANUAL",
      );
      if (children.items.length >= MAX_SUBTASKS) {
        throw new DomainError("task.subtask_limit");
      }
      // Une sous-tâche hérite du projet du parent (RF-22).
      projectId = parent.projectId;
      dueDate = undefined;
      dueTime = undefined;
    }

    if (projectId !== undefined) {
      const project = await this.projects.findById(projectId, auth.workspaceId);
      if (project === undefined) {
        throw new DomainError("project.not_found");
      }
      if (project.archivedAt !== null) {
        throw new DomainError("task.project_archived");
      }
    }

    // RF-13 : une section n'existe que dans son projet ; hors projet, ou dans
    // un autre projet, la demande est rejetée plutôt que silencieusement ignorée.
    if (draft.sectionId !== undefined && draft.sectionId !== null) {
      const section = await this.projects.findSection(draft.sectionId, auth.workspaceId);
      if (section === undefined || section.projectId !== projectId) {
        throw new DomainError("task.section_invalid");
      }
    }

    // RF-50 : cinq rappels au total, et un rappel relatif exige une échéance.
    RemindersService.assertReminderBudget(
      draft.reminders,
      draft.reminderOffsets,
      dueDate,
    );

    return {
      ...draft,
      ...(projectId === undefined ? {} : { projectId }),
      ...(dueDate === undefined ? {} : { dueDate }),
      ...(dueTime === undefined ? {} : { dueTime }),
    };
  }

  private async validateTags(auth: AuthContext, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const unique = [...new Set(ids)];
    const found = await this.tags.findByIds(unique, auth.workspaceId);
    if (found.length !== unique.length) {
      throw new DomainError("task.tag_not_found");
    }
  }

  async findById(auth: AuthContext, rawId: string): Promise<Task> {
    const id = this.parseId(rawId);
    const task = await this.tasks.findById(id, auth.workspaceId);
    if (task === undefined) {
      throw new DomainError("task.not_found");
    }
    await this.assertReadable(auth, task);
    return task;
  }

  private parseId(rawId: string): string {
    const parsedId = uuidSchema.safeParse(rawId);
    if (!parsedId.success) {
      throw new DomainError("request.invalid_field", { field: "id" });
    }
    return parsedId.data;
  }

  private applyMutation(result: MutationResult, source: VersionSource): Task {
    if (result.status === "not_found") {
      throw new DomainError("task.not_found");
    }
    if (result.status === "conflict") {
      const params = { currentVersion: result.currentVersion };
      if (source === "if-match") {
        throw new DomainError("task.version_precondition_failed", params);
      }
      throw new DomainError("task.version_mismatch", params);
    }
    return result.task;
  }

  async update(
    auth: AuthContext,
    rawId: string,
    rawBody: unknown,
    ifMatch: string | undefined,
  ): Promise<Task> {
    const id = this.parseId(rawId);
    const parsed = taskUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const existing = await this.loadForWrite(auth, id);
    const { version, ...fields } = parsed.data;
    const expected = resolveExpectedVersion(version, ifMatch);
    const patch = await this.validateUpdate(auth, existing, fields);

    if (Object.keys(patch).length === 0) {
      throw new DomainError("request.empty_patch");
    }

    RemindersService.assertReminderBudget(
      patch.reminders ?? existing.reminders,
      patch.reminderOffsets ?? existing.reminderOffsets,
      patch.dueDate === undefined ? existing.dueDate : (patch.dueDate ?? undefined),
    );

    const updated = this.applyMutation(
      await this.tasks.update(id, auth.workspaceId, patch, expected.version, {
        actorId: auth.userId,
      }),
      expected.source,
    );

    // RF-28 : une occurrence terminée crée la suivante, sans rattrapage.
    if (
      existing.status !== "DONE" &&
      updated.status === "DONE" &&
      updated.recurrenceRule !== undefined &&
      updated.dueDate !== undefined &&
      updated.parentId === undefined
    ) {
      const mode: RecurrenceMode = updated.recurrenceMode;
      const completedOn = (updated.completedAt ?? new Date().toISOString()).slice(0, 10);
      const nextDate = nextOccurrence(updated.recurrenceRule, updated.dueDate, mode, completedOn);
      const next = await this.tasks.create(
        {
          title: updated.title,
          priority: updated.priority,
          tagIds: updated.tagIds,
          reminders: updated.reminders,
          reminderOffsets: updated.reminderOffsets,
          recurrenceMode: updated.recurrenceMode,
          recurrenceRule: updated.recurrenceRule,
          dueDate: nextDate,
          ...(updated.description === undefined ? {} : { description: updated.description }),
          ...(updated.projectId === undefined ? {} : { projectId: updated.projectId }),
          ...(updated.dueTime === undefined ? {} : { dueTime: updated.dueTime }),
          ...(updated.startDate === undefined ? {} : { startDate: updated.startDate }),
          ...(updated.estimateMinutes === undefined
            ? {}
            : { estimateMinutes: updated.estimateMinutes }),
        },
        auth.workspaceId,
        { actorId: auth.userId },
      );
      await this.reminders.scheduleTask(next, {
        userId: auth.userId,
        workspaceId: auth.workspaceId,
      });
    }

    // RF-50 : une tâche terminée ou annulée ne doit plus rappeler son échéance.
    if (updated.status === "DONE" || updated.status === "CANCELLED") {
      await this.reminders.cancelTask(updated.id);
    } else {
      // Toute modification d'échéance ou de rappel replanifie (idempotent).
      await this.reminders.scheduleTask(updated, {
        userId: auth.userId,
        workspaceId: auth.workspaceId,
      });
    }

    this.realtime?.publish(auth.workspaceId, "task.updated", updated.id, auth.userId);
    return updated;
  }

  private async validateUpdate(
    auth: AuthContext,
    existing: Task,
    fields: Omit<typeof taskUpdateSchema._output, "version">,
  ): Promise<TaskPatch> {
    await this.validateTags(auth, fields.tagIds ?? []);
    if (fields.recurrenceRule !== undefined && fields.recurrenceRule !== null) {
      assertRecurrenceRule(fields.recurrenceRule);
    }

    const patch: { -readonly [K in keyof TaskPatch]: TaskPatch[K] } = {
      ...(fields.title === undefined ? {} : { title: fields.title }),
      ...(fields.description === undefined ? {} : { description: fields.description }),
      ...(fields.projectId === undefined ? {} : { projectId: fields.projectId }),
      ...(fields.sectionId === undefined ? {} : { sectionId: fields.sectionId }),
      ...(fields.assigneeId === undefined ? {} : { assigneeId: fields.assigneeId }),
      ...(fields.dueDate === undefined ? {} : { dueDate: fields.dueDate }),
      ...(fields.dueTime === undefined ? {} : { dueTime: fields.dueTime }),
      ...(fields.startDate === undefined ? {} : { startDate: fields.startDate }),
      ...(fields.priority === undefined ? {} : { priority: fields.priority }),
      ...(fields.tagIds === undefined ? {} : { tagIds: fields.tagIds }),
      ...(fields.reminders === undefined ? {} : { reminders: fields.reminders }),
      ...(fields.reminderOffsets === undefined
        ? {}
        : { reminderOffsets: fields.reminderOffsets }),
      ...(fields.recurrenceRule === undefined ? {} : { recurrenceRule: fields.recurrenceRule }),
      ...(fields.recurrenceMode === undefined ? {} : { recurrenceMode: fields.recurrenceMode }),
      ...(fields.estimateMinutes === undefined
        ? {}
        : { estimateMinutes: fields.estimateMinutes }),
      ...(fields.status === undefined ? {} : { status: fields.status }),
      ...(fields.pinned === undefined ? {} : { pinned: fields.pinned }),
    };

    if (fields.parentId !== undefined) {
      if (fields.parentId === null) {
        const children = await this.tasks.list(
          { parentId: existing.id, includeCompleted: true },
          auth.workspaceId,
          { limit: 1 },
          "MANUAL",
        );
        if (children.items.length > 0) {
          throw new DomainError("task.parent_invalid");
        }
        patch.parentId = null;
      } else {
        if (fields.parentId === existing.id) {
          throw new DomainError("task.parent_invalid");
        }
        const parent = await this.tasks.findById(fields.parentId, auth.workspaceId);
        if (parent === undefined || parent.parentId !== undefined) {
          throw new DomainError("task.parent_invalid");
        }
        const children = await this.tasks.list(
          { parentId: parent.id, includeCompleted: true },
          auth.workspaceId,
          { limit: MAX_SUBTASKS + 1 },
          "MANUAL",
        );
        if (children.items.length >= MAX_SUBTASKS) {
          throw new DomainError("task.subtask_limit");
        }
        if (fields.dueDate !== undefined && fields.dueDate !== null) {
          throw new DomainError("task.subtask_due_date");
        }
        patch.parentId = parent.id;
        patch.projectId = parent.projectId ?? null;
        patch.dueDate = null;
        patch.dueTime = null;
      }
    }

    if (existing.parentId !== undefined) {
      if (fields.dueDate !== undefined && fields.dueDate !== null) {
        throw new DomainError("task.subtask_due_date");
      }
      if (fields.projectId !== undefined) {
        throw new DomainError("task.parent_invalid");
      }
    }

    const projectId = patch.projectId === undefined ? existing.projectId : patch.projectId;
    if (projectId !== null && projectId !== undefined) {
      const project = await this.projects.findById(projectId, auth.workspaceId);
      if (project === undefined) {
        throw new DomainError("project.not_found");
      }
      if (project.archivedAt !== null) {
        throw new DomainError("task.project_archived");
      }
      // RF-80 : déplacer une tâche vers un projet exige d'y contribuer.
      if (patch.projectId !== undefined) {
        await this.projectAccess.requireProjectAccess(auth, project.id, "contribute");
      }
    }

    // RF-80 : seul le gestionnaire du projet (ou du workspace) assigne, et
    // seulement une personne qui participe à ce projet.
    if (patch.assigneeId !== undefined && patch.assigneeId !== null) {
      if (projectId !== null && projectId !== undefined) {
        await this.projectAccess.requireProjectAccess(auth, projectId, "manage");
        const members = await this.projects.listMembers(projectId, auth.workspaceId);
        if (!members.some((member) => member.userId === patch.assigneeId)) {
          throw new DomainError("task.assignee_invalid");
        }
      } else {
        const role = await this.workspaces.roleOf(auth.workspaceId, patch.assigneeId);
        if (role === undefined) {
          throw new DomainError("task.assignee_invalid");
        }
      }
    }

    // RF-13 : la section doit appartenir au projet final de la tâche.
    if (fields.sectionId !== undefined) {
      if (fields.sectionId === null) {
        patch.sectionId = null;
      } else {
        const section = await this.projects.findSection(fields.sectionId, auth.workspaceId);
        if (section === undefined || section.projectId !== projectId) {
          throw new DomainError("task.section_invalid");
        }
        patch.sectionId = section.id;
      }
    } else if (patch.projectId !== undefined && patch.projectId !== existing.projectId) {
      // Changer de projet (ou revenir dans l'Inbox) détache la section : elle
      // appartenait à l'ancien projet, la garder créerait un lien incohérent.
      patch.sectionId = null;
    }

    return patch;
  }

  async remove(
    auth: AuthContext,
    rawId: string,
    rawQuery: unknown,
    ifMatch: string | undefined,
  ): Promise<void> {
    const id = this.parseId(rawId);
    const parsed = versionQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    await this.loadForWrite(auth, id);
    const expected = resolveExpectedVersion(parsed.data.version, ifMatch);
    this.applyMutation(
      await this.tasks.remove(id, auth.workspaceId, expected.version, { actorId: auth.userId }),
      expected.source,
    );
    await this.reminders.cancelTask(id);
    this.realtime?.publish(auth.workspaceId, "task.deleted", id, auth.userId);
  }

  async restore(auth: AuthContext, rawId: string): Promise<Task> {
    const id = this.parseId(rawId);
    const scope = await this.scopeOf(auth);
    if (scope !== undefined) {
      const deleted = await this.tasks.listDeleted(auth.workspaceId, scope);
      if (!deleted.some((task) => task.id === id)) {
        throw new DomainError("task.not_found");
      }
    }
    const result = await this.tasks.restore(id, auth.workspaceId, {
      actorId: auth.userId,
    });
    if (result.status !== "ok") {
      throw new DomainError("task.not_found");
    }
    await this.reminders.scheduleTask(result.task, {
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });
    return result.task;
  }

  async list(auth: AuthContext, rawQuery: unknown): Promise<TaskListResponse> {
    const parsed = taskListQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const { cursor, limit, status, priority, projectId, inbox, parentId, tagIds, due, q, includeCompleted, sort } =
      parsed.data;
    const today = due === undefined ? undefined : localDateIn(await this.tasks.userTimezone(auth.userId));
    const filters: TaskFilters = {
      ...(today === undefined ? {} : { today }),
      ...(status === undefined ? {} : { status }),
      ...(priority === undefined ? {} : { priority }),
      ...(projectId === undefined ? {} : { projectId }),
      ...(inbox === undefined ? {} : { inbox }),
      ...(parentId === undefined ? {} : { parentId }),
      ...(tagIds === undefined ? {} : { tagIds }),
      ...(due === undefined ? {} : { due }),
      ...(q === undefined ? {} : { q }),
      ...(includeCompleted === undefined ? {} : { includeCompleted }),
    };
    const after = cursor === undefined ? undefined : decodeCursor(cursor, sort);

    const page = await this.tasks.list(
      filters,
      auth.workspaceId,
      after === undefined ? { limit } : { limit, after },
      sort,
      await this.scopeOf(auth),
    );
    const last = page.items.at(-1);

    return {
      items: [...page.items],
      nextCursor: page.hasMore && last !== undefined ? encodeCursor(last, sort) : null,
    };
  }

  async reorder(auth: AuthContext, rawBody: unknown): Promise<readonly Task[]> {
    const parsed = taskOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    return this.tasks.reorder(parsed.data.ids, auth.workspaceId, { actorId: auth.userId });
  }

  async emptyInbox(auth: AuthContext, rawBody: unknown): Promise<{ moved: number }> {
    const parsed = inboxEmptySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const project = await this.projects.findById(parsed.data.projectId, auth.workspaceId);
    if (project === undefined) {
      throw new DomainError("project.not_found");
    }
    if (project.archivedAt !== null) {
      throw new DomainError("task.project_archived");
    }
    await this.projectAccess.requireProjectAccess(auth, project.id, "contribute");
    const moved = await this.tasks.emptyInbox(parsed.data.projectId, auth.workspaceId, {
      actorId: auth.userId,
    }, await this.scopeOf(auth));
    return { moved };
  }

  async trash(auth: AuthContext): Promise<TrashResponse> {
    const scope = await this.scopeOf(auth);
    const [tasks, projects] = await Promise.all([
      this.tasks.listDeleted(auth.workspaceId, scope),
      this.projects.listDeleted(auth.workspaceId, scope === undefined ? undefined : scope.actorId),
    ]);
    return { tasks: [...tasks], projects: [...projects] };
  }

  // RF-30 : action groupée. Le lot est résolu en entier avant la première
  // écriture : une tâche inconnue ou d'un autre workspace fait échouer la
  // requête sans laisser un lot à moitié appliqué. Chaque tâche passe ensuite
  // par le chemin de mise à jour normal, donc récurrence, rappels et journal de
  // sync restent identiques à une modification unitaire.
  async bulk(auth: AuthContext, rawBody: unknown): Promise<TaskBulkResult> {
    const parsed = taskBulkSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const command = parsed.data;
    // Un identifiant répété ne compte qu'une fois dans le lot.
    const ids = [...new Set(command.ids)];
    const tasks: Task[] = [];
    for (const id of ids) {
      tasks.push(await this.findById(auth, id));
    }

    if (command.action === "DELETE") {
      for (const task of tasks) {
        await this.remove(auth, task.id, { version: task.version }, undefined);
      }
      return { updated: tasks.length };
    }

    const patch: TaskUpdate =
      command.action === "COMPLETE"
        ? { status: "DONE" }
        : command.action === "STATUS"
          ? { status: command.status }
          : command.action === "PRIORITY"
            ? { priority: command.priority }
            : { projectId: command.projectId };

    for (const task of tasks) {
      await this.update(auth, task.id, { ...patch, version: task.version }, undefined);
    }
    return { updated: tasks.length };
  }
}
