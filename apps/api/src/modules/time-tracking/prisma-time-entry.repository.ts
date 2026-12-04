import { Inject, Injectable } from "@nestjs/common";
import type { TimeEntry } from "@focus/contracts";
import { uuidV7 } from "../../common/uuid-v7";
import { PrismaService } from "../../database/prisma.service";
import { toTimeEntry } from "./time-entry.mapper";
import type {
  TimeEntryDraft,
  TimeEntryPatch,
  TimeEntryRepository,
} from "./time-entry.repository";

@Injectable()
export class PrismaTimeEntryRepository implements TimeEntryRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(draft: TimeEntryDraft): Promise<TimeEntry> {
    const row = await this.prisma.timeEntry.create({
      data: {
        id: uuidV7(),
        userId: draft.userId,
        taskId: draft.taskId,
        startedAt: draft.startedAt,
        endedAt: draft.endedAt,
        durationSeconds: draft.durationSeconds,
        source: draft.source,
      },
    });
    return toTimeEntry(row);
  }

  async findById(id: string, userId: string): Promise<TimeEntry | null> {
    const row = await this.prisma.timeEntry.findFirst({
      where: { id, userId },
    });
    return row === null ? null : toTimeEntry(row);
  }

  async list(userId: string, taskId?: string): Promise<readonly TimeEntry[]> {
    const rows = await this.prisma.timeEntry.findMany({
      where: {
        userId,
        ...(taskId === undefined ? {} : { taskId }),
      },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    });
    return rows.map(toTimeEntry);
  }

  async update(
    id: string,
    userId: string,
    patch: TimeEntryPatch,
  ): Promise<TimeEntry | "not_found"> {
    const existing = await this.prisma.timeEntry.findFirst({
      where: { id, userId },
    });
    if (existing === null) {
      return "not_found";
    }
    const row = await this.prisma.timeEntry.update({
      where: { id },
      data: {
        ...(patch.startedAt === undefined
          ? {}
          : { startedAt: patch.startedAt }),
        ...(patch.endedAt === undefined
          ? {}
          : { endedAt: patch.endedAt === null ? null : patch.endedAt }),
        ...(patch.durationSeconds === undefined
          ? {}
          : { durationSeconds: patch.durationSeconds }),
      },
    });
    return toTimeEntry(row);
  }

  async remove(id: string, userId: string): Promise<boolean> {
    const deleted = await this.prisma.timeEntry.deleteMany({
      where: { id, userId },
    });
    return deleted.count > 0;
  }

  async findActiveByUser(userId: string): Promise<TimeEntry | null> {
    const row = await this.prisma.timeEntry.findFirst({
      where: {
        userId,
        endedAt: null,
      },
      orderBy: [{ startedAt: "desc" }],
    });
    return row === null ? null : toTimeEntry(row);
  }
}
