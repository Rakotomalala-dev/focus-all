import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { normalizeTagName } from "../tags/tag.mapper";
import type {
  ImportProject,
  ImportRepository,
  ImportTag,
  ImportTask,
} from "./import.repository";

@Injectable()
export class PrismaImportRepository implements ImportRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async projectExists(id: string): Promise<boolean> {
    const row = await this.prisma.project.findUnique({
      where: { id },
      select: { id: true },
    });
    return row !== null;
  }

  async createProject(project: ImportProject): Promise<void> {
    await this.prisma.project.create({
      data: {
        id: project.id,
        workspaceId: project.workspaceId,
        name: project.name,
        color: project.color,
      },
    });
  }

  async tagExists(name: string, workspaceId: string): Promise<boolean> {
    // Un tag est unique par espace et par nom : réimporter ne doit pas créer
    // « Maison » une seconde fois dans le même espace.
    const row = await this.prisma.tag.findFirst({
      where: { workspaceId, name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    return row !== null;
  }

  async createTag(tag: ImportTag): Promise<void> {
    await this.prisma.tag.create({
      data: {
        id: tag.id,
        workspaceId: tag.workspaceId,
        name: tag.name,
        // La contrainte d'unicité porte sur la forme normalisée (RF-15).
        nameNormalized: normalizeTagName(tag.name),
        color: tag.color,
      },
    });
  }

  async taskExists(id: string): Promise<boolean> {
    const row = await this.prisma.task.findUnique({
      where: { id },
      select: { id: true },
    });
    return row !== null;
  }

  async createTask(task: ImportTask): Promise<void> {
    await this.prisma.task.create({
      data: {
        id: task.id,
        workspaceId: task.workspaceId,
        projectId: task.projectId,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate,
        completedAt: task.completedAt,
      },
    });
  }

  async findProjectInWorkspace(
    id: string,
    workspaceId: string,
  ): Promise<string | null> {
    const row = await this.prisma.project.findFirst({
      where: { id, workspaceId },
      select: { id: true },
    });
    return row === null ? null : row.id;
  }
}
