import { BadRequestException } from "@nestjs/common";
import {
  MAX_SAVED_VIEWS,
  type SavedView,
  type SavedViewDraft,
  type SavedViewFilters,
} from "@focus/contracts";
import { describe, expect, it } from "vitest";
import type { AuthContext } from "../auth/auth-context";
import type { SavedViewPatch, SavedViewRepository } from "./saved-view.repository";
import { SavedViewsService } from "./saved-views.service";

const USER_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000001";
const WORKSPACE_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000002";
const AUTH: AuthContext = { userId: USER_ID, workspaceId: WORKSPACE_ID };

const OTHER_WORKSPACE = "018f3b3c-1a2b-7c3d-8e4f-000000000003";

const FILTERS: SavedViewFilters = { priority: "HIGH", inbox: true };

class FakeSavedViewRepository implements SavedViewRepository {
  private readonly views = new Map<string, { workspaceId: string; view: SavedView }>();
  private sequence = 0;

  async list(workspaceId: string): Promise<readonly SavedView[]> {
    return [...this.views.values()]
      .filter((entry) => entry.workspaceId === workspaceId)
      .map((entry) => entry.view);
  }

  async create(draft: SavedViewDraft, workspaceId: string): Promise<SavedView | "name_taken"> {
    const duplicate = [...this.views.values()].some(
      (entry) => entry.workspaceId === workspaceId && entry.view.name === draft.name,
    );
    if (duplicate) {
      return "name_taken";
    }
    this.sequence += 1;
    const id = `018f3b3c-1a2b-7c3d-8e4f-${String(this.sequence).padStart(12, "0")}`;
    const view: SavedView = {
      id,
      name: draft.name,
      filters: draft.filters,
      pinned: draft.pinned,
      createdAt: "2026-12-08T10:00:00.000Z",
      updatedAt: "2026-12-08T10:00:00.000Z",
    };
    this.views.set(id, { workspaceId, view });
    return view;
  }

  async update(
    id: string,
    workspaceId: string,
    patch: SavedViewPatch,
  ): Promise<SavedView | "not_found" | "name_taken"> {
    const entry = this.views.get(id);
    if (entry === undefined || entry.workspaceId !== workspaceId) {
      return "not_found";
    }
    const view: SavedView = {
      ...entry.view,
      ...(patch.name === undefined ? {} : { name: patch.name }),
      ...(patch.filters === undefined ? {} : { filters: patch.filters }),
      ...(patch.pinned === undefined ? {} : { pinned: patch.pinned }),
      updatedAt: "2026-12-08T11:00:00.000Z",
    };
    this.views.set(id, { workspaceId, view });
    return view;
  }

  async remove(id: string, workspaceId: string): Promise<boolean> {
    const entry = this.views.get(id);
    if (entry === undefined || entry.workspaceId !== workspaceId) {
      return false;
    }
    this.views.delete(id);
    return true;
  }
}

function service(): SavedViewsService {
  return new SavedViewsService(new FakeSavedViewRepository());
}

describe("SavedViewsService", () => {
  it("crée une vue nommée avec ses filtres", async () => {
    const created = await service().create(AUTH, { name: "Urgent sans projet", filters: FILTERS });

    expect(created.name).toBe("Urgent sans projet");
    expect(created.filters).toEqual(FILTERS);
    expect(created.pinned).toBe(false);
  });

  it("refuse un doublon de nom dans le même espace", async () => {
    const views = service();
    await views.create(AUTH, { name: "Aujourd'hui", filters: {} });

    await expect(views.create(AUTH, { name: "Aujourd'hui", filters: {} })).rejects.toMatchObject({
      messageKey: "saved_view.name_taken",
      status: 409,
    });
  });

  it("isole les vues par espace de travail", async () => {
    const views = service();
    await views.create(AUTH, { name: "Personnelle", filters: {} });

    const other = await views.list({ userId: USER_ID, workspaceId: OTHER_WORKSPACE });
    expect(other.items).toEqual([]);
    expect((await views.list(AUTH)).items).toHaveLength(1);
  });

  it("épingle une vue et conserve son nom", async () => {
    const views = service();
    const created = await views.create(AUTH, { name: "Semaine", filters: FILTERS });

    const updated = await views.update(AUTH, created.id, { pinned: true });

    expect(updated.pinned).toBe(true);
    expect(updated.name).toBe("Semaine");
    expect(updated.filters).toEqual(FILTERS);
  });

  it("refuse un identifiant inconnu en 404", async () => {
    await expect(
      service().update(AUTH, "018f3b3c-1a2b-7c3d-8e4f-0000000000ff", { pinned: true }),
    ).rejects.toMatchObject({ messageKey: "saved_view.not_found", status: 404 });
  });

  it("supprime une vue et signale l'absence", async () => {
    const views = service();
    const created = await views.create(AUTH, { name: "À supprimer", filters: {} });

    await views.remove(AUTH, created.id);
    expect((await views.list(AUTH)).items).toEqual([]);

    await expect(views.remove(AUTH, created.id)).rejects.toMatchObject({
      messageKey: "saved_view.not_found",
    });
  });

  it("exige au moins un champ lors d'une mise à jour", async () => {
    const views = service();
    const created = await views.create(AUTH, { name: "Vide", filters: {} });

    await expect(views.update(AUTH, created.id, {})).rejects.toMatchObject({
      messageKey: "request.empty_patch",
    });
  });

  it("rejette un corps invalide avant d'atteindre le repository", async () => {
    await expect(service().create(AUTH, { name: "", filters: {} })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("plafonne le nombre de vues par espace", async () => {
    const views = service();
    for (let index = 0; index < MAX_SAVED_VIEWS; index += 1) {
      await views.create(AUTH, { name: `Vue ${String(index)}`, filters: {} });
    }

    await expect(
      views.create(AUTH, { name: "Une de trop", filters: {} }),
    ).rejects.toMatchObject({ messageKey: "saved_view.limit_reached", status: 409 });
  });
});
