import type {
  Project,
  ProjectDraftInput,
  ProjectMemberDraft,
  ProjectRole,
  ProjectSection,
} from "@focus/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProjectPatchInput } from "../../../data/projects/project-repository";
import { projectRepository } from "../../../data/projects/project-repository-instance";

const PROJECT_LIST_KEY = ["projects", "list"] as const;
const PROJECT_SECTIONS_KEY = ["projects", "sections"] as const;
const PROJECT_MEMBERS_KEY = ["projects", "members"] as const;

export function useProjects() {
  return useQuery({
    queryKey: PROJECT_LIST_KEY,
    queryFn: () => projectRepository.list(),
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: ProjectDraftInput) => projectRepository.create(draft),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROJECT_LIST_KEY });
    },
  });
}

export function useUpdateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ project, patch }: { readonly project: Project; readonly patch: ProjectPatchInput }) =>
      projectRepository.update(project, patch),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROJECT_LIST_KEY });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (project: Project) => projectRepository.remove(project),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROJECT_LIST_KEY });
    },
  });
}

export function useReorderProjects() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: readonly string[]) => projectRepository.reorder(ids),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROJECT_LIST_KEY });
    },
  });
}

// RF-13 : les sections sont des métadonnées de projet ; une suppression change
// aussi le `sectionId` des tâches concernées, donc les listes sont invalidées.
export function useProjectSections(projectId: string | undefined) {
  return useQuery({
    queryKey: [...PROJECT_SECTIONS_KEY, projectId],
    queryFn: () => projectRepository.listSections(projectId ?? ""),
    enabled: projectId !== undefined,
  });
}

export function useCreateProjectSection(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => projectRepository.createSection(projectId, name),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROJECT_SECTIONS_KEY });
    },
  });
}

export function useRenameProjectSection(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { readonly section: ProjectSection; readonly name: string }) =>
      projectRepository.renameSection(projectId, input.section.id, input.name),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROJECT_SECTIONS_KEY });
    },
  });
}

export function useDeleteProjectSection(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sectionId: string) => projectRepository.removeSection(projectId, sectionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROJECT_SECTIONS_KEY });
      await queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

// RF-80 : membres du projet partagé. Le serveur dit aussi si le compte courant
// peut gérer le partage (`canManage`), donc l'écran n'a rien à déduire.
export function useProjectMembers(projectId: string | undefined) {
  return useQuery({
    queryKey: [...PROJECT_MEMBERS_KEY, projectId],
    queryFn: () => projectRepository.members(projectId ?? ""),
    enabled: projectId !== undefined,
  });
}

export function useAddProjectMember(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: ProjectMemberDraft) => projectRepository.addMember(projectId, draft),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [...PROJECT_MEMBERS_KEY, projectId] });
    },
  });
}

export function useUpdateProjectMemberRole(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { readonly userId: string; readonly role: ProjectRole }) =>
      projectRepository.updateMemberRole(projectId, input.userId, input.role),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [...PROJECT_MEMBERS_KEY, projectId] });
    },
  });
}

export function useRemoveProjectMember(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => projectRepository.removeMember(projectId, userId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [...PROJECT_MEMBERS_KEY, projectId] });
    },
  });
}

export function useRestoreProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => projectRepository.restore(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PROJECT_LIST_KEY });
    },
  });
}
