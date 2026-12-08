export type ImportProject = {
  readonly id: string;
  readonly workspaceId: string;
  readonly name: string;
  readonly color: string | null;
};

export type ImportTag = {
  readonly id: string;
  readonly workspaceId: string;
  readonly name: string;
  readonly color: string | null;
};

export type ImportTask = {
  readonly id: string;
  readonly workspaceId: string;
  readonly projectId: string | null;
  readonly title: string;
  readonly description: string | null;
  readonly status: "TODO" | "IN_PROGRESS" | "DONE" | "CANCELLED";
  readonly priority: "NONE" | "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  readonly dueDate: Date | null;
  readonly completedAt: Date | null;
};

export interface ImportRepository {
  projectExists(id: string): Promise<boolean>;
  createProject(project: ImportProject): Promise<void>;
  tagExists(name: string, workspaceId: string): Promise<boolean>;
  createTag(tag: ImportTag): Promise<void>;
  taskExists(id: string): Promise<boolean>;
  createTask(task: ImportTask): Promise<void>;
  /** Projet réellement présent dans l'espace d'accueil, ou `null`. */
  findProjectInWorkspace(
    id: string,
    workspaceId: string,
  ): Promise<string | null>;
}

export const IMPORT_REPOSITORY = "IMPORT_REPOSITORY";
