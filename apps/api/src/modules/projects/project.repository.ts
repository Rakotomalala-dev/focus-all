import type {
  Project,
  ProjectDraft,
  ProjectMember,
  ProjectRole,
  ProjectSection,
} from "@focus/contracts";

// RF-80 : un membre de projet tel que stocké. Le port reste indépendant de
// Prisma, comme le reste du module.
export type ProjectMemberRow = {
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly role: ProjectRole;
  readonly addedAt: Date;
};

export type ProjectPatch = {
  readonly name?: string;
  readonly color?: string | null;
  readonly description?: string | null;
  readonly archivedAt?: Date | null;
};

export type ProjectMutationResult =
  | { readonly status: "ok"; readonly project: Project }
  | { readonly status: "not_found" }
  | { readonly status: "conflict"; readonly currentVersion: number }
  | { readonly status: "name_taken" };

// RF-13 : les sections appartiennent au projet et n'ont pas de version
// optimiste — un renommage est idempotent et sans conflit métier.
export type ProjectSectionMutationResult =
  | { readonly status: "ok"; readonly section: ProjectSection }
  | { readonly status: "not_found" };

export type ProjectCreateResult =
  | { readonly status: "ok"; readonly project: Project }
  | { readonly status: "name_taken" };

// Port du module : le service ne dépend pas de Prisma (N-1/N-2).
export interface ProjectRepository {
  create(
    draft: ProjectDraft,
    workspaceId: string,
    actorId: string | undefined,
  ): Promise<ProjectCreateResult>;
  // `visibleTo` limite la liste aux projets partagés avec ce compte ; absent,
  // la liste couvre tout le workspace (propriétaire, administrateur, lecteur).
  list(workspaceId: string, visibleTo?: string): Promise<readonly Project[]>;
  listMemberProjectIds(workspaceId: string, userId: string): Promise<readonly string[]>;
  findMemberRole(projectId: string, userId: string): Promise<ProjectRole | undefined>;
  listMembers(projectId: string, workspaceId: string): Promise<readonly ProjectMember[]>;
  findWorkspaceUserByEmail(
    workspaceId: string,
    email: string,
  ): Promise<{ readonly userId: string } | undefined>;
  upsertMember(input: {
    readonly projectId: string;
    readonly workspaceId: string;
    readonly userId: string;
    readonly role: ProjectRole;
    readonly addedById: string | undefined;
  }): Promise<ProjectMember | undefined>;
  updateMemberRole(
    projectId: string,
    workspaceId: string,
    userId: string,
    role: ProjectRole,
  ): Promise<ProjectMember | undefined>;
  removeMember(projectId: string, workspaceId: string, userId: string): Promise<boolean>;
  findById(id: string, workspaceId: string): Promise<Project | undefined>;
  update(
    id: string,
    workspaceId: string,
    patch: ProjectPatch,
    expectedVersion: number,
    actorId: string | undefined,
  ): Promise<ProjectMutationResult>;
  remove(
    id: string,
    workspaceId: string,
    expectedVersion: number,
    actorId: string | undefined,
  ): Promise<ProjectMutationResult>;
  listDeleted(workspaceId: string, visibleTo?: string): Promise<readonly Project[]>;
  restore(
    id: string,
    workspaceId: string,
    actorId: string | undefined,
  ): Promise<ProjectMutationResult>;
  reorder(
    ids: readonly string[],
    workspaceId: string,
    actorId: string | undefined,
  ): Promise<readonly Project[]>;
  listSections(projectId: string, workspaceId: string): Promise<readonly ProjectSection[]>;
  findSection(sectionId: string, workspaceId: string): Promise<ProjectSection | undefined>;
  createSection(projectId: string, name: string, workspaceId: string): Promise<ProjectSection>;
  updateSection(
    sectionId: string,
    projectId: string,
    workspaceId: string,
    name: string,
  ): Promise<ProjectSectionMutationResult>;
  removeSection(sectionId: string, projectId: string, workspaceId: string): Promise<boolean>;
}

export const PROJECT_REPOSITORY = "PROJECT_REPOSITORY";
