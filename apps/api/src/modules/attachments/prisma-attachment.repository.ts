import { Inject, Injectable } from "@nestjs/common";
import type {
  AttachmentRepository,
  NewAttachment,
  StoredAttachment,
} from "./attachment.repository";
import { PrismaService } from "../../database/prisma.service";

type AttachmentRow = {
  readonly id: string;
  readonly taskId: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly storageKey: string;
  readonly createdAt: Date;
};

function toStored(row: AttachmentRow): StoredAttachment {
  return {
    id: row.id,
    taskId: row.taskId,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    storageKey: row.storageKey,
    createdAt: row.createdAt.toISOString(),
  };
}

const SELECT = {
  id: true,
  taskId: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
  storageKey: true,
  createdAt: true,
} as const;

@Injectable()
export class PrismaAttachmentRepository implements AttachmentRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async taskExists(workspaceId: string, taskId: string): Promise<boolean> {
    const row = await this.prisma.task.findFirst({
      where: { id: taskId, workspaceId, deletedAt: null },
      select: { id: true },
    });
    return row !== null;
  }

  async create(input: NewAttachment): Promise<StoredAttachment> {
    const row = await this.prisma.attachment.create({
      data: {
        id: input.id,
        workspaceId: input.workspaceId,
        taskId: input.taskId,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storageKey: input.storageKey,
      },
      select: SELECT,
    });
    return toStored(row);
  }

  async listByTask(workspaceId: string, taskId: string): Promise<readonly StoredAttachment[]> {
    const rows = await this.prisma.attachment.findMany({
      where: { workspaceId, taskId },
      orderBy: { createdAt: "desc" },
      select: SELECT,
    });
    return rows.map(toStored);
  }

  async find(workspaceId: string, id: string): Promise<StoredAttachment | null> {
    const row = await this.prisma.attachment.findFirst({
      where: { id, workspaceId },
      select: SELECT,
    });
    return row === null ? null : toStored(row);
  }

  async remove(workspaceId: string, id: string): Promise<boolean> {
    const result = await this.prisma.attachment.deleteMany({ where: { id, workspaceId } });
    return result.count > 0;
  }

  async storageKeysForPurgedTasks(
    cutoff: Date,
    workspaceId?: string,
  ): Promise<readonly string[]> {
    const trashed = { deletedAt: { not: null, lte: cutoff } };
    const rows = await this.prisma.attachment.findMany({
      where: {
        ...(workspaceId === undefined ? {} : { workspaceId }),
        task: { OR: [trashed, { parent: trashed }] },
      },
      select: { storageKey: true },
    });
    return rows.map((row) => row.storageKey);
  }

  async storageKeysForPurgedAccounts(cutoff: Date): Promise<readonly string[]> {
    const rows = await this.prisma.attachment.findMany({
      where: {
        workspace: { owner: { deletedAt: { not: null, lte: cutoff } } },
      },
      select: { storageKey: true },
    });
    return rows.map((row) => row.storageKey);
  }
}
