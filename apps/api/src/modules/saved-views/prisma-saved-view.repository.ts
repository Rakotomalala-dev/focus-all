import { Inject, Injectable } from "@nestjs/common";
import { savedViewFiltersSchema, type SavedView, type SavedViewDraft } from "@focus/contracts";
import { Prisma } from "@prisma/client";
import { uuidV7 } from "../../common/uuid-v7";
import { PrismaService } from "../../database/prisma.service";
import type { SavedViewPatch, SavedViewRepository } from "./saved-view.repository";

const UNIQUE_VIOLATION = "P2002";

// Le nom est unique par espace de travail : deux vues homonymes rendraient la
// liste ambiguë. PostgreSQL renvoie P2002, que le service traduit en 409.
function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

type SavedViewRow = {
  readonly id: string;
  readonly name: string;
  readonly filters: unknown;
  readonly pinned: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
};

function toSavedView(row: SavedViewRow): SavedView {
  return {
    id: row.id,
    name: row.name,
    filters: savedViewFiltersSchema.parse(row.filters),
    pinned: row.pinned,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class PrismaSavedViewRepository implements SavedViewRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(workspaceId: string): Promise<readonly SavedView[]> {
    const rows = await this.prisma.savedView.findMany({
      where: { workspaceId },
      orderBy: [{ pinned: "desc" }, { name: "asc" }],
    });
    return rows.map((row) => toSavedView(row));
  }

  async create(draft: SavedViewDraft, workspaceId: string): Promise<SavedView | "name_taken"> {
    try {
      const row = await this.prisma.savedView.create({
        data: {
          id: uuidV7(),
          workspaceId,
          name: draft.name,
          filters: { ...draft.filters },
          pinned: draft.pinned,
        },
      });
      return toSavedView(row);
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        return "name_taken";
      }
      throw error;
    }
  }

  async update(
    id: string,
    workspaceId: string,
    patch: SavedViewPatch,
  ): Promise<SavedView | "not_found" | "name_taken"> {
    try {
      const result = await this.prisma.savedView.updateMany({
        where: { id, workspaceId },
        data: {
          ...(patch.name === undefined ? {} : { name: patch.name }),
          ...(patch.filters === undefined ? {} : { filters: { ...patch.filters } }),
          ...(patch.pinned === undefined ? {} : { pinned: patch.pinned }),
        },
      });
      if (result.count === 0) {
        return "not_found";
      }
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        return "name_taken";
      }
      throw error;
    }

    const row = await this.prisma.savedView.findFirst({ where: { id, workspaceId } });
    return row === null ? "not_found" : toSavedView(row);
  }

  async remove(id: string, workspaceId: string): Promise<boolean> {
    const result = await this.prisma.savedView.deleteMany({ where: { id, workspaceId } });
    return result.count > 0;
  }
}
