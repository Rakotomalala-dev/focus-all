import type { Project, ProjectDraft, ProjectSection } from "@focus/contracts";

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
  list(workspaceId: string): Promise<readonly Project[]>;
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
  listDeleted(workspaceId: string): Promise<readonly Project[]>;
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
