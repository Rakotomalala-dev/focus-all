import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type {
  Project,
  ProjectDraft,
  ProjectMember,
  ProjectRole,
  ProjectSection,
} from "@focus/contracts";
import { uuidV7 } from "../../common/uuid-v7";
import { PrismaService } from "../../database/prisma.service";
import { toTask, toTaskPayload } from "../tasks/task.mapper";
import { toProject, toProjectPayload, toProjectSection } from "./project.mapper";
import type {
  ProjectCreateResult,
  ProjectMutationResult,
  ProjectPatch,
  ProjectRepository,
  ProjectSectionMutationResult,
} from "./project.repository";

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

const MEMBER_SELECT = {
  role: true,
  createdAt: true,
  user: { select: { id: true, email: true, displayName: true, avatarUrl: true } },
} as const;

type MemberRow = {
  readonly role: ProjectRole;
  readonly createdAt: Date;
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly displayName: string;
    readonly avatarUrl: string | null;
  };
};

function toMember(row: MemberRow): ProjectMember {
  return {
    userId: row.user.id,
    email: row.user.email,
    displayName: row.user.displayName,
    avatarUrl: row.user.avatarUrl,
    role: row.role,
    addedAt: row.createdAt.toISOString(),
  };
}


// Toute écriture de projet et son `SyncChange` partagent la transaction (N-4) :
// un client ne peut pas voir un projet modifié sans son changement.
@Injectable()
export class PrismaProjectRepository implements ProjectRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(fn, { maxWait: 10_000, timeout: 20_000 });
  }

  private recordChange(
    tx: Prisma.TransactionClient,
    change: {
      readonly workspaceId: string;
      readonly entityId: string;
      readonly operation: "UPSERT" | "DELETE";
      readonly version: number;
      readonly payload: Prisma.InputJsonObject;
      readonly actorId: string | undefined;
    },
  ): Promise<unknown> {
    return tx.syncChange.create({
      data: {
        workspaceId: change.workspaceId,
        entityType: "project",
        entityId: change.entityId,
        operation: change.operation,
        version: change.version,
        payload: change.payload,
        ...(change.actorId === undefined ? {} : { actorId: change.actorId }),
      },
    });
  }

  async create(
    draft: ProjectDraft,
    workspaceId: string,
    actorId: string | undefined,
  ): Promise<ProjectCreateResult> {
    try {
      return await this.transaction(async (tx) => {
        const max = await tx.project.aggregate({
          where: { workspaceId, deletedAt: null },
          _max: { sortOrder: true },
        });
        const sortOrder = max._max.sortOrder?.plus(1) ?? new Prisma.Decimal(1);

        const row = await tx.project.create({
          data: {
            id: uuidV7(),
            workspaceId,
            name: draft.name,
            sortOrder,
            version: 0,
            ...(draft.color === undefined ? {} : { color: draft.color }),
            ...(draft.description === undefined ? {} : { description: draft.description }),
          },
        });

        // RF-80 : le créateur gère son projet sans qu'un administrateur du
        // workspace doive l'ajouter à la main.
        if (actorId !== undefined) {
          await tx.projectMember.create({
            data: { projectId: row.id, userId: actorId, role: "MANAGER", addedById: actorId },
          });
        }

        const project = toProject(row);
        await this.recordChange(tx, {
          workspaceId,
          entityId: row.id,
          operation: "UPSERT",
          version: row.version,
          payload: toProjectPayload(project),
          actorId,
        });
        return { status: "ok", project };
      });
    } catch (error) {
      // L'index partiel `lower(name)` est la seule autorité : vérifier puis
      // insérer laisserait une course entre deux créations simultanées.
      if (isUniqueViolation(error)) {
        return { status: "name_taken" };
      }
      throw error;
    }
  }

  async list(workspaceId: string, visibleTo?: string): Promise<readonly Project[]> {
    const rows = await this.prisma.project.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        ...(visibleTo === undefined ? {} : { members: { some: { userId: visibleTo } } }),
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    return rows.map(toProject);
  }

  async listMemberProjectIds(workspaceId: string, userId: string): Promise<readonly string[]> {
    const rows = await this.prisma.projectMember.findMany({
      where: { userId, project: { workspaceId, deletedAt: null } },
      select: { projectId: true },
    });
    return rows.map((row) => row.projectId);
  }

  async findMemberRole(projectId: string, userId: string): Promise<ProjectRole | undefined> {
    const row = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      select: { role: true },
    });
    return row?.role;
  }

  async listMembers(projectId: string, workspaceId: string): Promise<readonly ProjectMember[]> {
    const rows = await this.prisma.projectMember.findMany({
      where: { projectId, project: { workspaceId } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: MEMBER_SELECT,
    });
    return rows.map(toMember);
  }

  async findWorkspaceUserByEmail(
    workspaceId: string,
    email: string,
  ): Promise<{ readonly userId: string } | undefined> {
    const row = await this.prisma.workspaceMember.findFirst({
      where: { workspaceId, user: { email } },
      select: { userId: true },
    });
    return row === null ? undefined : { userId: row.userId };
  }

  async upsertMember(input: {
    readonly projectId: string;
    readonly workspaceId: string;
    readonly userId: string;
    readonly role: ProjectRole;
    readonly addedById: string | undefined;
  }): Promise<ProjectMember | undefined> {
    // Le projet est relu dans le workspace : un identifiant d'un autre espace ne
    // doit jamais créer une adhésion.
    const project = await this.prisma.project.findFirst({
      where: { id: input.projectId, workspaceId: input.workspaceId, deletedAt: null },
      select: { id: true },
    });
    if (project === null) {
      return undefined;
    }
    const row = await this.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: input.projectId, userId: input.userId } },
      create: {
        projectId: input.projectId,
        userId: input.userId,
        role: input.role,
        ...(input.addedById === undefined ? {} : { addedById: input.addedById }),
      },
      update: { role: input.role },
      select: MEMBER_SELECT,
    });
    return toMember(row);
  }

  async updateMemberRole(
    projectId: string,
    workspaceId: string,
    userId: string,
    role: ProjectRole,
  ): Promise<ProjectMember | undefined> {
    const member = await this.prisma.projectMember.findFirst({
      where: { projectId, userId, project: { workspaceId } },
      select: { userId: true },
    });
    if (member === null) {
      return undefined;
    }
    const row = await this.prisma.projectMember.update({
      where: { projectId_userId: { projectId, userId } },
      data: { role },
      select: MEMBER_SELECT,
    });
    return toMember(row);
  }

  async removeMember(projectId: string, workspaceId: string, userId: string): Promise<boolean> {
    const deleted = await this.prisma.projectMember.deleteMany({
      where: { projectId, userId, project: { workspaceId } },
    });
    return deleted.count > 0;
  }

  async findById(id: string, workspaceId: string): Promise<Project | undefined> {
    const row = await this.prisma.project.findFirst({
      where: { id, workspaceId, deletedAt: null },
    });
    return row === null ? undefined : toProject(row);
  }

  async update(
    id: string,
    workspaceId: string,
    patch: ProjectPatch,
    expectedVersion: number,
    actorId: string | undefined,
  ): Promise<ProjectMutationResult> {
    try {
      return await this.transaction(async (tx) => {
        const existing = await tx.project.findFirst({
          where: { id, workspaceId, deletedAt: null },
        });
        if (existing === null) {
          return { status: "not_found" };
        }
        if (existing.version !== expectedVersion) {
          return { status: "conflict", currentVersion: existing.version };
        }

        const updated = await tx.project.updateMany({
          where: { id, workspaceId, deletedAt: null, version: expectedVersion },
          data: {
            ...(patch.name === undefined ? {} : { name: patch.name }),
            ...(patch.color === undefined ? {} : { color: patch.color }),
            ...(patch.description === undefined ? {} : { description: patch.description }),
            ...(patch.archivedAt === undefined ? {} : { archivedAt: patch.archivedAt }),
            version: { increment: 1 },
          },
        });
        if (updated.count === 0) {
          const current = await tx.project.findFirst({
            where: { id, workspaceId, deletedAt: null },
          });
          return current === null
            ? { status: "not_found" }
            : { status: "conflict", currentVersion: current.version };
        }

        const row = await tx.project.findUniqueOrThrow({ where: { id } });
        const project = toProject(row);
        await this.recordChange(tx, {
          workspaceId,
          entityId: id,
          operation: "UPSERT",
          version: row.version,
          payload: toProjectPayload(project),
          actorId,
        });
        return { status: "ok", project };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { status: "name_taken" };
      }
      throw error;
    }
  }

  async remove(
    id: string,
    workspaceId: string,
    expectedVersion: number,
    actorId: string | undefined,
  ): Promise<ProjectMutationResult> {
    return this.transaction(async (tx) => {
      const existing = await tx.project.findFirst({
        where: { id, workspaceId, deletedAt: null },
      });
      if (existing === null) {
        return { status: "not_found" };
      }
      if (existing.version !== expectedVersion) {
        return { status: "conflict", currentVersion: existing.version };
      }

      const updated = await tx.project.updateMany({
        where: { id, workspaceId, deletedAt: null, version: expectedVersion },
        data: { deletedAt: new Date(), version: { increment: 1 } },
      });
      if (updated.count === 0) {
        const current = await tx.project.findFirst({
          where: { id, workspaceId, deletedAt: null },
        });
        return current === null
          ? { status: "not_found" }
          : { status: "conflict", currentVersion: current.version };
      }

      // Les tâches du projet partent dans la corbeille avec lui (RF-10/RF-29),
      // dans la même transaction que le tombstone. Chaque tâche voit sa version
      // avancée et son `SyncChange` DELETE, sinon un client hors ligne garderait
      // des tâches vivantes rattachées à un projet supprimé.
      const taskIds = (
        await tx.task.findMany({
          where: { workspaceId, projectId: id, deletedAt: null },
          select: { id: true },
        })
      ).map((task) => task.id);

      if (taskIds.length > 0) {
        const deletedAt = new Date();
        await tx.task.updateMany({
          where: { workspaceId, id: { in: taskIds }, deletedAt: null },
          data: {
            deletedAt,
            version: { increment: 1 },
            ...(actorId === undefined ? {} : { updatedBy: actorId }),
          },
        });

        const moved = await tx.task.findMany({ where: { id: { in: taskIds } } });
        for (const taskRow of moved) {
          await tx.syncChange.create({
            data: {
              workspaceId,
              entityType: "task",
              entityId: taskRow.id,
              operation: "DELETE",
              version: taskRow.version,
              payload: { id: taskRow.id },
              ...(actorId === undefined ? {} : { actorId }),
            },
          });
        }
      }

      const row = await tx.project.findUniqueOrThrow({ where: { id } });
      await this.recordChange(tx, {
        workspaceId,
        entityId: id,
        operation: "DELETE",
        version: row.version,
        payload: { id },
        actorId,
      });
      return { status: "ok", project: toProject(row) };
    });
  }

  async listDeleted(workspaceId: string, visibleTo?: string): Promise<readonly Project[]> {
    const rows = await this.prisma.project.findMany({
      where: {
        workspaceId,
        deletedAt: { not: null },
        ...(visibleTo === undefined ? {} : { members: { some: { userId: visibleTo } } }),
      },
      orderBy: [{ deletedAt: "desc" }, { id: "desc" }],
    });
    return rows.map(toProject);
  }

  async restore(
    id: string,
    workspaceId: string,
    actorId: string | undefined,
  ): Promise<ProjectMutationResult> {
    return this.transaction(async (tx) => {
      const existing = await tx.project.findFirst({
        where: { id, workspaceId, deletedAt: { not: null } },
      });
      if (existing === null) {
        return { status: "not_found" };
      }
      const row = await tx.project.update({
        where: { id },
        data: {
          deletedAt: null,
          version: { increment: 1 },
        },
      });
      await this.recordChange(tx, {
        workspaceId,
        entityId: id,
        operation: "UPSERT",
        version: row.version,
        payload: toProjectPayload(toProject(row)),
        actorId,
      });

      // Les tâches supprimées avec le projet reviennent ensemble.
      const tasks = await tx.task.findMany({
        where: { workspaceId, projectId: id, deletedAt: { not: null } },
      });
      for (const task of tasks) {
        const restored = await tx.task.update({
          where: { id: task.id },
          data: { deletedAt: null, version: { increment: 1 } },
        });
        await tx.syncChange.create({
          data: {
            workspaceId,
            entityType: "task",
            entityId: restored.id,
            operation: "UPSERT",
            version: restored.version,
            payload: toTaskPayload(toTask(restored)),
            ...(actorId === undefined ? {} : { actorId }),
          },
        });
      }
      return { status: "ok", project: toProject(row) };
    });
  }

  async reorder(
    ids: readonly string[],
    workspaceId: string,
    actorId: string | undefined,
  ): Promise<readonly Project[]> {
    return this.transaction(async (tx) => {
      const projects: Project[] = [];
      for (const [index, id] of ids.entries()) {
        const updated = await tx.project.updateMany({
          where: { id, workspaceId, deletedAt: null },
          data: { sortOrder: new Prisma.Decimal(index + 1), version: { increment: 1 } },
        });
        if (updated.count === 0) {
          continue;
        }
        const row = await tx.project.findUniqueOrThrow({ where: { id } });
        const project = toProject(row);
        projects.push(project);
        await this.recordChange(tx, {
          workspaceId,
          entityId: id,
          operation: "UPSERT",
          version: row.version,
          payload: toProjectPayload(project),
          actorId,
        });
      }
      return projects;
    });
  }

  // RF-13 : les sections sont scopées par projet et par workspace. Aucune
  // écriture de `SyncChange` : le protocole de sync ne transporte que tâches et
  // projets au MVP ; les sections restent des métadonnées en ligne.
  async listSections(projectId: string, workspaceId: string): Promise<readonly ProjectSection[]> {
    const rows = await this.prisma.projectSection.findMany({
      where: { projectId, workspaceId },
      orderBy: { sortOrder: "asc" },
    });
    return rows.map(toProjectSection);
  }

  async findSection(sectionId: string, workspaceId: string): Promise<ProjectSection | undefined> {
    const row = await this.prisma.projectSection.findFirst({
      where: { id: sectionId, workspaceId },
    });
    return row === null ? undefined : toProjectSection(row);
  }

  async createSection(
    projectId: string,
    name: string,
    workspaceId: string,
  ): Promise<ProjectSection> {
    const max = await this.prisma.projectSection.aggregate({
      where: { projectId, workspaceId },
      _max: { sortOrder: true },
    });
    const sortOrder = max._max.sortOrder?.plus(1) ?? new Prisma.Decimal(1);
    const row = await this.prisma.projectSection.create({
      data: { id: uuidV7(), workspaceId, projectId, name, sortOrder },
    });
    return toProjectSection(row);
  }

  async updateSection(
    sectionId: string,
    projectId: string,
    workspaceId: string,
    name: string,
  ): Promise<ProjectSectionMutationResult> {
    const updated = await this.prisma.projectSection.updateMany({
      where: { id: sectionId, projectId, workspaceId },
      data: { name },
    });
    if (updated.count === 0) {
      return { status: "not_found" };
    }
    const row = await this.prisma.projectSection.findUniqueOrThrow({ where: { id: sectionId } });
    return { status: "ok", section: toProjectSection(row) };
  }

  // `Task.sectionId` est en `ON DELETE SET NULL` : supprimer une section ne
  // supprime aucune tâche, elle les renvoie dans la liste non sectionnée.
  async removeSection(
    sectionId: string,
    projectId: string,
    workspaceId: string,
  ): Promise<boolean> {
    const deleted = await this.prisma.projectSection.deleteMany({
      where: { id: sectionId, projectId, workspaceId },
    });
    return deleted.count > 0;
  }
}
