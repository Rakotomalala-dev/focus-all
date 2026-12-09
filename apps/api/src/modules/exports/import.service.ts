import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { z } from "zod";
import {
  accountExportSchema,
  importCsvRequestSchema,
  taskPrioritySchema,
  taskStatusSchema,
  uuidSchema,
  type ImportSummary,
} from "@focus/contracts";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import { parseAccountCsv } from "./account-import-csv";
import type { ImportRepository } from "./import.repository";
import { IMPORT_REPOSITORY } from "./import.repository";

// Les lignes exportées sont des lignes Prisma complètes : on ne lit que les
// champs nécessaires, et un champ absent ou invalide fait échouer tout l'import
// plutôt que de produire une base à moitié remplie.

const projectRowSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1).max(60),
  color: z.string().max(32).nullable().optional(),
});

const tagRowSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1).max(40),
  color: z.string().max(32).nullable().optional(),
});

const taskRowSchema = z.object({
  id: uuidSchema,
  title: z.string().trim().min(1).max(500),
  description: z.string().max(10_000).nullable().optional(),
  status: taskStatusSchema.default("TODO"),
  priority: taskPrioritySchema.default("NONE"),
  dueDate: z.string().datetime().nullable().optional(),
  completedAt: z.string().datetime().nullable().optional(),
  projectId: uuidSchema.nullable().optional(),
});

type ImportRows = {
  readonly projects: readonly Record<string, unknown>[];
  readonly tags: readonly Record<string, unknown>[];
  readonly tasks: readonly Record<string, unknown>[];
};

@Injectable()
export class ImportService {
  constructor(
    @Inject(IMPORT_REPOSITORY) private readonly imports: ImportRepository,
  ) {}

  /**
   * Réimporte un export dans l'espace courant. Deux formats sont acceptés :
   * l'export JSON tel quel, et le CSV produit par `GET /me/export/:id/download`
   * (`{ format: "csv", content }`). L'opération est idempotente : un identifiant
   * déjà présent est ignoré, un tag de même nom n'est pas dupliqué.
   */
  async import(auth: AuthContext, rawBody: unknown): Promise<ImportSummary> {
    const csv = importCsvRequestSchema.safeParse(rawBody);
    const rows = csv.success ? parseAccountCsv(csv.data.content) : this.parseJson(rawBody);
    return this.importRows(auth, rows);
  }

  private parseJson(rawBody: unknown): ImportRows {
    const parsed = accountExportSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    return {
      projects: parsed.data.projects,
      tags: parsed.data.tags,
      tasks: parsed.data.tasks,
    };
  }

  private async importRows(auth: AuthContext, rows: ImportRows): Promise<ImportSummary> {
    const projects = this.parseRows(rows.projects, projectRowSchema, "projects");
    const tags = this.parseRows(rows.tags, tagRowSchema, "tags");
    const tasks = this.parseRows(rows.tasks, taskRowSchema, "tasks");

    let projectsCreated = 0;
    for (const project of projects) {
      if (await this.imports.projectExists(project.id)) {
        continue;
      }
      await this.imports.createProject({
        id: project.id,
        workspaceId: auth.workspaceId,
        name: project.name,
        color: project.color ?? null,
      });
      projectsCreated += 1;
    }

    let tagsCreated = 0;
    for (const tag of tags) {
      if (await this.imports.tagExists(tag.name, auth.workspaceId)) {
        continue;
      }
      await this.imports.createTag({
        id: tag.id,
        workspaceId: auth.workspaceId,
        name: tag.name,
        color: tag.color ?? null,
      });
      tagsCreated += 1;
    }

    let tasksCreated = 0;
    let tasksSkipped = 0;
    for (const task of tasks) {
      if (await this.imports.taskExists(task.id)) {
        tasksSkipped += 1;
        continue;
      }
      // Un projet exporté d'un autre espace n'est rattaché que s'il vit
      // réellement dans l'espace d'accueil ; sinon la tâche reste sans projet.
      const projectId =
        task.projectId === undefined || task.projectId === null
          ? null
          : await this.imports.findProjectInWorkspace(task.projectId, auth.workspaceId);

      await this.imports.createTask({
        id: task.id,
        workspaceId: auth.workspaceId,
        projectId,
        title: task.title,
        description: task.description ?? null,
        status: task.status,
        priority: task.priority,
        dueDate: this.toDate(task.dueDate),
        completedAt: this.toDate(task.completedAt),
      });
      tasksCreated += 1;
    }

    return { projectsCreated, tagsCreated, tasksCreated, tasksSkipped };
  }

  private parseRows<S extends z.ZodTypeAny>(
    rows: readonly Record<string, unknown>[],
    schema: S,
    field: string,
  ): readonly z.output<S>[] {
    return rows.map((row, index) => {
      const parsed = schema.safeParse(row);
      if (!parsed.success) {
        throw new DomainErrorWithField(field, index, describeIssues(parsed.error.issues));
      }
      return parsed.data;
    });
  }

  private toDate(value: string | null | undefined): Date | null {
    return value === null || value === undefined ? null : new Date(value);
  }
}

// Erreur de ligne : le client reçoit un 400 qui nomme le tableau fautif, sans
// quoi un fichier de 2 000 lignes serait indébogable.
class DomainErrorWithField extends BadRequestException {
  constructor(field: string, index: number, detail: readonly string[]) {
    super({ field, index, detail });
  }
}
