import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  projectOrderSchema,
  projectDraftSchema,
  projectMemberDraftSchema,
  projectMemberListResponseSchema,
  projectMemberRoleUpdateSchema,
  projectSectionDraftSchema,
  projectSectionUpdateSchema,
  projectUpdateSchema,
  uuidSchema,
  versionQuerySchema,
  type Project,
  type ProjectListResponse,
  type ProjectMember,
  type ProjectMemberListResponse,
  type ProjectSection,
  type ProjectSectionListResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import {
  WORKSPACE_REPOSITORY,
  type WorkspaceRepository,
} from "../workspaces/workspace.repository";
import {
  PROJECT_REPOSITORY,
  type ProjectMutationResult,
  type ProjectPatch,
  type ProjectRepository,
} from "./project.repository";

function parseIfMatch(ifMatch: string | undefined): number | undefined {
  if (ifMatch === undefined) {
    return undefined;
  }
  const match = /^(?:W\/)?"?([0-9]+)"?$/.exec(ifMatch.trim());
  if (match === null) {
    throw new DomainError("request.invalid_field", { field: "If-Match" });
  }
  return Number(match[1]);
}

type VersionSource = "payload" | "if-match";

// RF-80 : niveau d'accès au projet partagé. `read` correspond au lecteur du
// workspace, `contribute` au membre `CONTRIBUTOR` du projet, `manage` au
// `MANAGER` du projet ou à un `OWNER`/`ADMIN` du workspace.
export type ProjectAccess = "read" | "contribute" | "manage";

const ACCESS_RANK: Readonly<Record<ProjectAccess, number>> = {
  read: 1,
  contribute: 2,
  manage: 3,
};

function resolveExpectedVersion(
  fromPayload: number | undefined,
  ifMatch: string | undefined,
): { readonly version: number; readonly source: VersionSource } {
  if (fromPayload !== undefined) {
    return { version: fromPayload, source: "payload" };
  }
  const fromHeader = parseIfMatch(ifMatch);
  if (fromHeader !== undefined) {
    return { version: fromHeader, source: "if-match" };
  }
  throw new DomainError("request.missing_version");
}

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(PROJECT_REPOSITORY) private readonly projects: ProjectRepository,
    @Inject(WORKSPACE_REPOSITORY) private readonly workspaces: WorkspaceRepository,
  ) {}

  async create(auth: AuthContext, rawBody: unknown): Promise<Project> {
    const parsed = projectDraftSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const result = await this.projects.create(parsed.data, auth.workspaceId, auth.userId);
    if (result.status === "name_taken") {
      throw new DomainError("project.name_taken");
    }
    return result.project;
  }

  // RF-80 : un membre ordinaire ne voit que les projets qu'on lui a partagés.
  // Les gestionnaires du workspace gardent la vue complète.
  async list(auth: AuthContext): Promise<ProjectListResponse> {
    const role = await this.workspaces.roleOf(auth.workspaceId, auth.userId);
    const items = await this.projects.list(
      auth.workspaceId,
      role === "MEMBER" ? auth.userId : undefined,
    );
    return { items: [...items] };
  }

  private parseId(rawId: string): string {
    const parsed = uuidSchema.safeParse(rawId);
    if (!parsed.success) {
      throw new DomainError("request.invalid_field", { field: "id" });
    }
    return parsed.data;
  }

  private async accessOf(auth: AuthContext, projectId: string): Promise<ProjectAccess | undefined> {
    const role = await this.workspaces.roleOf(auth.workspaceId, auth.userId);
    if (role === undefined) {
      return undefined;
    }
    if (role === "OWNER" || role === "ADMIN") {
      return "manage";
    }
    if (role === "VIEWER") {
      return "read";
    }
    const projectRole = await this.projects.findMemberRole(projectId, auth.userId);
    if (projectRole === undefined) {
      return undefined;
    }
    return projectRole === "MANAGER" ? "manage" : "contribute";
  }

  // Le projet est relu dans le workspace courant : un identifiant étranger
  // donne 404 sans révéler son existence.
  private async requireAccess(
    auth: AuthContext,
    rawId: string,
    need: ProjectAccess,
  ): Promise<Project> {
    const id = this.parseId(rawId);
    const project = await this.projects.findById(id, auth.workspaceId);
    if (project === undefined) {
      throw new DomainError("project.not_found");
    }
    const access = await this.accessOf(auth, id);
    if (access === undefined) {
      throw new DomainError("project.not_found");
    }
    if (ACCESS_RANK[access] < ACCESS_RANK[need]) {
      throw new DomainError("project.forbidden");
    }
    return project;
  }

  // Portée publique : les tâches d'un projet héritent de son accès.
  async requireProjectAccess(
    auth: AuthContext,
    rawProjectId: string,
    need: ProjectAccess,
  ): Promise<void> {
    await this.requireAccess(auth, rawProjectId, need);
  }

  async accessFor(auth: AuthContext, projectId: string): Promise<ProjectAccess | undefined> {
    return this.accessOf(auth, projectId);
  }

  async findById(auth: AuthContext, rawId: string): Promise<Project> {
    return this.requireAccess(auth, rawId, "read");
  }

  private applyMutation(result: ProjectMutationResult, source: VersionSource): Project {
    if (result.status === "not_found") {
      throw new DomainError("project.not_found");
    }
    if (result.status === "name_taken") {
      throw new DomainError("project.name_taken");
    }
    if (result.status === "conflict") {
      const params = { currentVersion: result.currentVersion };
      if (source === "if-match") {
        throw new DomainError("project.version_precondition_failed", params);
      }
      throw new DomainError("project.version_mismatch", params);
    }
    return result.project;
  }

  async update(
    auth: AuthContext,
    rawId: string,
    rawBody: unknown,
    ifMatch: string | undefined,
  ): Promise<Project> {
    // Validation de la forme avant la lecture : une requête sans version est
    // un 400, quel que soit l'identifiant fourni.
    const parsed = projectUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const { version, archived, ...fields } = parsed.data;
    const expected = resolveExpectedVersion(version, ifMatch);
    const project = await this.requireAccess(auth, rawId, "manage");

    const patch: ProjectPatch = {
      ...(fields.name === undefined ? {} : { name: fields.name }),
      ...(fields.color === undefined ? {} : { color: fields.color }),
      ...(fields.description === undefined ? {} : { description: fields.description }),
      // Archiver est réversible ; la date reste l'unique source de vérité.
      ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }),
    };
    if (Object.keys(patch).length === 0) {
      throw new DomainError("request.empty_patch");
    }

    return this.applyMutation(
      await this.projects.update(project.id, auth.workspaceId, patch, expected.version, auth.userId),
      expected.source,
    );
  }

  async remove(
    auth: AuthContext,
    rawId: string,
    rawQuery: unknown,
    ifMatch: string | undefined,
  ): Promise<void> {
    const project = await this.requireAccess(auth, rawId, "manage");
    const parsedQuery = versionQuerySchema.safeParse(rawQuery);
    if (!parsedQuery.success) {
      throw new BadRequestException(describeIssues(parsedQuery.error.issues));
    }

    const expected = resolveExpectedVersion(parsedQuery.data.version, ifMatch);
    this.applyMutation(
      await this.projects.remove(project.id, auth.workspaceId, expected.version, auth.userId),
      expected.source,
    );
  }

  async reorder(auth: AuthContext, rawBody: unknown): Promise<readonly Project[]> {
    const parsed = projectOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    // Toute la liste doit être gérable : réordonner un projet qu'on ne gère pas
    // ferait avancer sa version à l'insu de son gestionnaire.
    for (const id of parsed.data.ids) {
      await this.requireAccess(auth, id, "manage");
    }
    return this.projects.reorder(parsed.data.ids, auth.workspaceId, auth.userId);
  }

  // ---------------------------------------------------------------------------
  // RF-80 — membres du projet
  // ---------------------------------------------------------------------------

  async listMembers(
    auth: AuthContext,
    rawProjectId: string,
  ): Promise<ProjectMemberListResponse> {
    const project = await this.requireAccess(auth, rawProjectId, "read");
    const access = await this.accessOf(auth, project.id);
    return projectMemberListResponseSchema.parse({
      items: await this.projects.listMembers(project.id, auth.workspaceId),
      canManage: access === "manage",
    });
  }

  // L'adresse doit déjà appartenir à un membre du workspace : le partage d'un
  // projet ne remplace pas l'invitation à l'espace.
  async addMember(
    auth: AuthContext,
    rawProjectId: string,
    rawBody: unknown,
  ): Promise<ProjectMember> {
    const project = await this.requireAccess(auth, rawProjectId, "manage");
    const parsed = projectMemberDraftSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const target = await this.projects.findWorkspaceUserByEmail(
      auth.workspaceId,
      parsed.data.email,
    );
    if (target === undefined) {
      throw new DomainError("project.member_not_workspace_member");
    }
    const member = await this.projects.upsertMember({
      projectId: project.id,
      workspaceId: auth.workspaceId,
      userId: target.userId,
      role: parsed.data.role,
      addedById: auth.userId,
    });
    if (member === undefined) {
      throw new DomainError("project.not_found");
    }
    return member;
  }

  async updateMemberRole(
    auth: AuthContext,
    rawProjectId: string,
    rawUserId: string,
    rawBody: unknown,
  ): Promise<ProjectMember> {
    const project = await this.requireAccess(auth, rawProjectId, "manage");
    const parsed = projectMemberRoleUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const target = this.parseId(rawUserId);
    if (target === auth.userId) {
      throw new DomainError("project.member_self");
    }
    const updated = await this.projects.updateMemberRole(
      project.id,
      auth.workspaceId,
      target,
      parsed.data.role,
    );
    if (updated === undefined) {
      throw new DomainError("project.member_not_found");
    }
    return updated;
  }

  async removeMember(
    auth: AuthContext,
    rawProjectId: string,
    rawUserId: string,
  ): Promise<void> {
    const project = await this.requireAccess(auth, rawProjectId, "manage");
    const target = this.parseId(rawUserId);
    if (target === auth.userId) {
      throw new DomainError("project.member_self");
    }
    const removed = await this.projects.removeMember(project.id, auth.workspaceId, target);
    if (!removed) {
      throw new DomainError("project.member_not_found");
    }
  }

  // ---------------------------------------------------------------------------
  // RF-13 — sections de projet
  // ---------------------------------------------------------------------------

  async listSections(auth: AuthContext, rawProjectId: string): Promise<ProjectSectionListResponse> {
    const project = await this.requireAccess(auth, rawProjectId, "read");
    const items = await this.projects.listSections(project.id, auth.workspaceId);
    return { items: [...items] };
  }

  async createSection(
    auth: AuthContext,
    rawProjectId: string,
    rawBody: unknown,
  ): Promise<ProjectSection> {
    const project = await this.requireAccess(auth, rawProjectId, "manage");
    const parsed = projectSectionDraftSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    return this.projects.createSection(project.id, parsed.data.name, auth.workspaceId);
  }

  async updateSection(
    auth: AuthContext,
    rawProjectId: string,
    rawSectionId: string,
    rawBody: unknown,
  ): Promise<ProjectSection> {
    const project = await this.requireAccess(auth, rawProjectId, "manage");
    const sectionId = this.parseId(rawSectionId);
    const parsed = projectSectionUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const result = await this.projects.updateSection(
      sectionId,
      project.id,
      auth.workspaceId,
      parsed.data.name,
    );
    if (result.status === "not_found") {
      throw new DomainError("project.section_not_found");
    }
    return result.section;
  }

  async removeSection(
    auth: AuthContext,
    rawProjectId: string,
    rawSectionId: string,
  ): Promise<void> {
    const project = await this.requireAccess(auth, rawProjectId, "manage");
    const sectionId = this.parseId(rawSectionId);
    const removed = await this.projects.removeSection(sectionId, project.id, auth.workspaceId);
    if (!removed) {
      throw new DomainError("project.section_not_found");
    }
  }

  // Restaurer un projet depuis la corbeille rend aussi ses tâches : seuls les
  // gestionnaires du workspace ou du projet le font.
  async restore(auth: AuthContext, rawId: string): Promise<Project> {
    const id = this.parseId(rawId);
    const role = await this.workspaces.roleOf(auth.workspaceId, auth.userId);
    if (role !== "OWNER" && role !== "ADMIN") {
      const projectRole = await this.projects.findMemberRole(id, auth.userId);
      if (projectRole !== "MANAGER") {
        throw new DomainError("project.not_found");
      }
    }
    const result = await this.projects.restore(id, auth.workspaceId, auth.userId);
    if (result.status === "not_found") {
      throw new DomainError("project.not_found");
    }
    if (result.status !== "ok") {
      throw new DomainError("project.name_taken");
    }
    return result.project;
  }
}
