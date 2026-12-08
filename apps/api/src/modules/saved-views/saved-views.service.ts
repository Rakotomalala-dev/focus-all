import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  MAX_SAVED_VIEWS,
  savedViewDraftSchema,
  savedViewUpdateSchema,
  uuidSchema,
  type SavedView,
  type SavedViewListResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import {
  SAVED_VIEW_REPOSITORY,
  type SavedViewPatch,
  type SavedViewRepository,
} from "./saved-view.repository";

@Injectable()
export class SavedViewsService {
  constructor(@Inject(SAVED_VIEW_REPOSITORY) private readonly views: SavedViewRepository) {}

  async list(auth: AuthContext): Promise<SavedViewListResponse> {
    const items = await this.views.list(auth.workspaceId);
    return { items: [...items], nextCursor: null };
  }

  async create(auth: AuthContext, rawBody: unknown): Promise<SavedView> {
    const parsed = savedViewDraftSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const existing = await this.views.list(auth.workspaceId);
    if (existing.length >= MAX_SAVED_VIEWS) {
      throw new DomainError("saved_view.limit_reached");
    }
    const created = await this.views.create(parsed.data, auth.workspaceId);
    if (created === "name_taken") {
      throw new DomainError("saved_view.name_taken");
    }
    return created;
  }

  async update(auth: AuthContext, rawId: string, rawBody: unknown): Promise<SavedView> {
    const id = this.parseId(rawId);
    const parsed = savedViewUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    if (
      parsed.data.name === undefined &&
      parsed.data.filters === undefined &&
      parsed.data.pinned === undefined
    ) {
      throw new DomainError("request.empty_patch");
    }

    const patch: SavedViewPatch = {
      ...(parsed.data.name === undefined ? {} : { name: parsed.data.name }),
      ...(parsed.data.filters === undefined ? {} : { filters: parsed.data.filters }),
      ...(parsed.data.pinned === undefined ? {} : { pinned: parsed.data.pinned }),
    };

    const result = await this.views.update(id, auth.workspaceId, patch);
    if (result === "not_found") {
      throw new DomainError("saved_view.not_found");
    }
    if (result === "name_taken") {
      throw new DomainError("saved_view.name_taken");
    }
    return result;
  }

  async remove(auth: AuthContext, rawId: string): Promise<void> {
    const removed = await this.views.remove(this.parseId(rawId), auth.workspaceId);
    if (!removed) {
      throw new DomainError("saved_view.not_found");
    }
  }

  private parseId(rawId: string): string {
    const parsed = uuidSchema.safeParse(rawId);
    if (!parsed.success) {
      throw new DomainError("request.invalid_field", { field: "id" });
    }
    return parsed.data;
  }
}
