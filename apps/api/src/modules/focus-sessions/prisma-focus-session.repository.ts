import { Inject, Injectable } from "@nestjs/common";
import type { FocusSession } from "@focus/contracts";
import { uuidV7 } from "../../common/uuid-v7";
import { PrismaService } from "../../database/prisma.service";
import { toFocusSession } from "./focus-session.mapper";
import type {
  FocusSessionDraft,
  FocusSessionPatch,
  FocusSessionRepository,
} from "./focus-session.repository";

@Injectable()
export class PrismaFocusSessionRepository implements FocusSessionRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(draft: FocusSessionDraft): Promise<FocusSession> {
    const row = await this.prisma.focusSession.create({
      data: {
        id: uuidV7(),
        userId: draft.userId,
        taskId: draft.taskId,
        phase: draft.phase as "FOCUS" | "SHORT_BREAK" | "LONG_BREAK",
        plannedSeconds: draft.plannedSeconds,
        startedAt: new Date(),
      },
    });
    return toFocusSession(row);
  }

  async findById(id: string, userId: string): Promise<FocusSession | null> {
    const row = await this.prisma.focusSession.findFirst({
      where: { id, userId },
    });
    return row === null ? null : toFocusSession(row);
  }

  async list(userId: string, taskId?: string): Promise<readonly FocusSession[]> {
    const rows = await this.prisma.focusSession.findMany({
      where: {
        userId,
        ...(taskId === undefined ? {} : { taskId }),
      },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    });
    return rows.map(toFocusSession);
  }

  async update(
    id: string,
    userId: string,
    patch: FocusSessionPatch,
  ): Promise<FocusSession | "not_found"> {
    const existing = await this.prisma.focusSession.findFirst({
      where: { id, userId },
    });
    if (existing === null) {
      return "not_found";
    }
    const row = await this.prisma.focusSession.update({
      where: { id },
      data: {
        ...(patch.actualSeconds === undefined
          ? {}
          : { actualSeconds: patch.actualSeconds }),
        ...(patch.completed === undefined ? {} : { completed: patch.completed }),
        ...(patch.endedAt === undefined
          ? {}
          : { endedAt: patch.endedAt === null ? null : new Date(patch.endedAt) }),
      },
    });
    return toFocusSession(row);
  }

  async remove(id: string, userId: string): Promise<boolean> {
    const deleted = await this.prisma.focusSession.deleteMany({
      where: { id, userId },
    });
    return deleted.count > 0;
  }
}
