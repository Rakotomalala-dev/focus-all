import { Inject, Injectable } from "@nestjs/common";
import {
  KANBAN_STATUSES,
  TODAY_SECTIONS,
  type KanbanStatus,
  type Project,
  type TodaySectionKey,
} from "@focus/contracts";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { toTask } from "../tasks/task.mapper";
import type {
  SubtaskSummary,
  ViewBucket,
  ViewTaskRow,
  ViewsRepository,
} from "./views.repository";

const DAY_MS = 24 * 60 * 60 * 1000;

function toDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

// Ordre d'affichage d'une section (RF-31) : priorité décroissante, puis
// échéance, puis ordre manuel. Il doit rester identique au tri du service
// (`compareCards`), sinon la borne garderait les mauvaises cartes.
const VIEW_ORDER: Prisma.TaskOrderByWithRelationInput[] = [
  { priority: "desc" },
  { dueDate: { sort: "asc", nulls: "last" } },
  { sortOrder: "asc" },
  { id: "asc" },
];

@Injectable()
export class PrismaViewsRepository implements ViewsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  // Une requête bornée par bucket + un agrégat sur la même condition : les
  // cartes affichées sont limitées, le compteur et la charge restent exacts.
  private async bucket(
    where: Prisma.TaskWhereInput,
    limit: number,
    orderBy: Prisma.TaskOrderByWithRelationInput[] = VIEW_ORDER,
  ): Promise<ViewBucket> {
    const [rows, aggregate] = await Promise.all([
      this.prisma.task.findMany({
        where,
        orderBy,
        take: limit,
        include: { project: { select: { name: true } } },
      }),
      this.prisma.task.aggregate({
        where,
        _count: { _all: true },
        _sum: { estimateMinutes: true },
      }),
    ]);

    return {
      rows: rows.map((row) => ({
        task: toTask(row),
        projectName: row.project?.name ?? null,
        boardOrder: row.boardOrder === null ? null : row.boardOrder.toFixed(15),
      })),
      count: aggregate._count._all,
      estimateMinutes: aggregate._sum.estimateMinutes ?? 0,
    };
  }

  async tasksForWindow(
    workspaceId: string,
    from: string,
    to: string,
  ): Promise<readonly ViewTaskRow[]> {
    const start = toDateOnly(from);
    const end = toDateOnly(to);
    const afterEnd = new Date(end.getTime() + DAY_MS);

    const rows = await this.prisma.task.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        // Les sous-tâches ne sont jamais des cartes de vue : elles sont
        // comptées par `subtasks()` et restent dans le détail de la tâche.
        parentId: null,
        OR: [
          { dueDate: { gte: start, lte: end } },
          { dueDate: { lt: start }, status: { notIn: ["DONE", "CANCELLED"] } },
          { pinnedAt: { not: null }, status: { notIn: ["DONE", "CANCELLED"] } },
          { status: "IN_PROGRESS" },
          { completedAt: { gte: start, lt: afterEnd } },
          { recurrenceRule: { not: null }, dueDate: { lte: end } },
        ],
      },
      include: { project: { select: { name: true } } },
    });

    return rows.map((row) => ({
      task: toTask(row),
      projectName: row.project?.name ?? null,
      boardOrder: row.boardOrder === null ? null : row.boardOrder.toFixed(15),
    }));
  }

  // Sections mutuellement exclusives, pour que les compteurs s'additionnent et
  // que la charge du jour soit exacte même quand l'affichage est tronqué.
  async todayBuckets(
    workspaceId: string,
    date: string,
    horizon: string,
    limit: number,
  ): Promise<ReadonlyMap<TodaySectionKey, ViewBucket>> {
    const start = toDateOnly(date);
    const end = toDateOnly(horizon);
    const afterEnd = new Date(start.getTime() + DAY_MS);

    const base: Prisma.TaskWhereInput = { workspaceId, deletedAt: null, parentId: null };
    const active: Prisma.TaskWhereInput = {
      ...base,
      status: { notIn: ["DONE", "CANCELLED"] },
    };

    const filters: Readonly<Record<TodaySectionKey, Prisma.TaskWhereInput>> = {
      OVERDUE: { ...active, dueDate: { lt: start } },
      TODAY: { ...active, dueDate: { equals: start } },
      IN_PROGRESS: {
        ...active,
        status: "IN_PROGRESS",
        dueDate: { gt: start, lte: end },
      },
      // Épinglée = active, épinglée, et absente des trois sections précédentes.
      PINNED: {
        ...active,
        pinnedAt: { not: null },
        OR: [
          { dueDate: null },
          { dueDate: { gt: end } },
          { dueDate: { gt: start, lte: end }, status: { not: "IN_PROGRESS" } },
        ],
      },
      COMPLETED: {
        ...base,
        status: "DONE",
        completedAt: { gte: start, lt: afterEnd },
      },
    };

    const buckets = await Promise.all(
      TODAY_SECTIONS.map(async (key) => {
        const filter = filters[key];
        return [key, await this.bucket(filter, limit)] as const;
      }),
    );

    return new Map(buckets);
  }

  async upcomingBuckets(
    workspaceId: string,
    from: string,
    to: string,
    limit: number,
  ): Promise<ReadonlyMap<string, ViewBucket>> {
    const start = toDateOnly(from);
    const end = toDateOnly(to);
    const where: Prisma.TaskWhereInput = {
      workspaceId,
      deletedAt: null,
      parentId: null,
      status: { notIn: ["DONE", "CANCELLED"] },
      dueDate: { gte: start, lte: end },
    };

    const groups = await this.prisma.task.groupBy({
      by: ["dueDate"],
      where,
      _count: { _all: true },
      _sum: { estimateMinutes: true },
    });

    const buckets = await Promise.all(
      groups.map(async (group) => {
        const date = group.dueDate;
        if (date === null) {
          return null;
        }
        const day = date.toISOString().slice(0, 10);
        const bounded = await this.bucket(
          { ...where, dueDate: { equals: date } },
          limit,
        );
        return [
          day,
          {
            rows: bounded.rows,
            count: group._count._all,
            estimateMinutes: group._sum.estimateMinutes ?? 0,
          },
        ] as const;
      }),
    );

    return new Map(
      buckets.filter(
        (entry): entry is readonly [string, ViewBucket] => entry !== null,
      ),
    );
  }

  async kanbanBuckets(
    workspaceId: string,
    projectId: string,
    limit: number,
  ): Promise<ReadonlyMap<KanbanStatus, ViewBucket>> {
    const where: Prisma.TaskWhereInput = {
      workspaceId,
      projectId,
      deletedAt: null,
      parentId: null,
      status: { in: [...KANBAN_STATUSES] },
    };

    const order: Prisma.TaskOrderByWithRelationInput[] = [
      { boardOrder: { sort: "asc", nulls: "last" } },
      { sortOrder: "asc" },
      { id: "asc" },
    ];

    const buckets = await Promise.all(
      KANBAN_STATUSES.map(async (status) => {
        const column = await this.bucket(
          { ...where, status },
          limit,
          order,
        );
        return [status, column] as const;
      }),
    );

    return new Map(buckets);
  }

  async subtasks(
    workspaceId: string,
    parentIds: readonly string[],
  ): Promise<ReadonlyMap<string, SubtaskSummary>> {
    const summary = new Map<string, { total: number; done: number }>();
    if (parentIds.length === 0) {
      return summary;
    }

    const groups = await this.prisma.task.groupBy({
      by: ["parentId", "status"],
      where: {
        workspaceId,
        deletedAt: null,
        parentId: { in: [...parentIds] },
      },
      _count: { _all: true },
    });

    for (const group of groups) {
      if (group.parentId === null) continue;
      const current = summary.get(group.parentId) ?? { total: 0, done: 0 };
      current.total += group._count._all;
      if (group.status === "DONE") {
        current.done += group._count._all;
      }
      summary.set(group.parentId, current);
    }

    return summary;
  }

  async findProject(
    workspaceId: string,
    projectId: string,
  ): Promise<Project | undefined> {
    const row = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId, deletedAt: null },
    });
    return row === null
      ? undefined
      : {
          id: row.id,
          name: row.name,
          color: row.color as Project["color"],
          description: row.description,
          sortOrder: row.sortOrder.toFixed(15),
          archivedAt: row.archivedAt?.toISOString() ?? null,
          version: row.version,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        };
  }
}
