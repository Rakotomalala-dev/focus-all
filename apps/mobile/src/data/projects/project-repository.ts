import {
  projectDraftSchema,
  projectListResponseSchema,
  projectMemberDraftSchema,
  projectMemberListResponseSchema,
  projectMemberRoleUpdateSchema,
  projectMemberSchema,
  projectSchema,
  projectSectionDraftSchema,
  projectSectionListResponseSchema,
  projectSectionSchema,
  projectUpdateSchema,
  type Project,
  type ProjectDraftInput,
  type ProjectMember,
  type ProjectMemberDraft,
  type ProjectMemberListResponse,
  type ProjectRole,
  type ProjectSection,
  type ProjectUpdate,
} from "@focus/contracts";
import type { HttpClient } from "../http/client";

export const PROJECTS_PATH = "/projects";

export type ProjectPatchInput = Omit<ProjectUpdate, "version">;

export type ProjectRepository = {
  readonly list: () => Promise<readonly Project[]>;
  readonly create: (draft: ProjectDraftInput) => Promise<Project>;
  readonly update: (project: Project, patch: ProjectPatchInput) => Promise<Project>;
  readonly remove: (project: Project) => Promise<void>;
  readonly reorder: (ids: readonly string[]) => Promise<readonly Project[]>;
  readonly restore: (id: string) => Promise<Project>;
  // RF-13 : sections du projet.
  readonly listSections: (projectId: string) => Promise<readonly ProjectSection[]>;
  readonly createSection: (projectId: string, name: string) => Promise<ProjectSection>;
  readonly renameSection: (projectId: string, sectionId: string, name: string) => Promise<ProjectSection>;
  readonly removeSection: (projectId: string, sectionId: string) => Promise<void>;
  // RF-80 : partage du projet, réservé aux gestionnaires du projet.
  readonly members: (projectId: string) => Promise<ProjectMemberListResponse>;
  readonly addMember: (projectId: string, draft: ProjectMemberDraft) => Promise<ProjectMember>;
  readonly updateMemberRole: (
    projectId: string,
    userId: string,
    role: ProjectRole,
  ) => Promise<ProjectMember>;
  readonly removeMember: (projectId: string, userId: string) => Promise<void>;
};

// 204 sans corps : le schéma vide évite un second chemin non validé.
const NO_CONTENT = { parse: (): void => undefined };

export function createProjectRepository(http: HttpClient): ProjectRepository {
  return {
    list: async () => {
      const response = await http.get(PROJECTS_PATH, projectListResponseSchema);
      return response.items;
    },

    create: async (draft) =>
      http.post(PROJECTS_PATH, projectDraftSchema.parse(draft), projectSchema),

    update: async (project, patch) => {
      // La version courante est celle de la liste : le serveur répond 409 si
      // elle est obsolète, sans dépendre d'un ETag mémorisé.
      const payload = projectUpdateSchema.parse({ ...patch, version: project.version });
      return http.patch(`${PROJECTS_PATH}/${project.id}`, payload, projectSchema);
    },

    remove: (project) =>
      http.delete(`${PROJECTS_PATH}/${project.id}`, NO_CONTENT, { version: project.version }),

    reorder: (ids) =>
      http.patch(`${PROJECTS_PATH}/order`, { ids }, {
        parse: (value: unknown) => {
          if (!Array.isArray(value)) {
            throw new Error("Réponse de réordonnancement invalide");
          }
          return value.map((item) => projectSchema.parse(item));
        },
      }),

    restore: (id) => http.post(`${PROJECTS_PATH}/${id}/restore`, undefined, projectSchema),

    listSections: async (projectId) => {
      const response = await http.get(
        `${PROJECTS_PATH}/${projectId}/sections`,
        projectSectionListResponseSchema,
      );
      return response.items;
    },

    createSection: (projectId, name) =>
      http.post(
        `${PROJECTS_PATH}/${projectId}/sections`,
        projectSectionDraftSchema.parse({ name }),
        projectSectionSchema,
      ),

    renameSection: (projectId, sectionId, name) =>
      http.patch(
        `${PROJECTS_PATH}/${projectId}/sections/${sectionId}`,
        projectSectionDraftSchema.parse({ name }),
        projectSectionSchema,
      ),

    removeSection: (projectId, sectionId) =>
      http.delete(`${PROJECTS_PATH}/${projectId}/sections/${sectionId}`, NO_CONTENT),

    members: (projectId) =>
      http.get(`${PROJECTS_PATH}/${projectId}/members`, projectMemberListResponseSchema),

    addMember: (projectId, draft) =>
      http.post(
        `${PROJECTS_PATH}/${projectId}/members`,
        projectMemberDraftSchema.parse(draft),
        projectMemberSchema,
      ),

    updateMemberRole: (projectId, userId, role) =>
      http.patch(
        `${PROJECTS_PATH}/${projectId}/members/${userId}`,
        projectMemberRoleUpdateSchema.parse({ role }),
        projectMemberSchema,
      ),

    removeMember: (projectId, userId) =>
      http.delete(`${PROJECTS_PATH}/${projectId}/members/${userId}`, NO_CONTENT),
  };
}
