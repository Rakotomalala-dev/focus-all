import type { KanbanStatus, Project, Task, TodaySectionKey } from "@focus/contracts";

// Une ligne de vue : la tâche est déjà mappée en contrat, le nom du projet et
// la clé d'ordre de carte restent internes au serveur.
export type ViewTaskRow = {
  readonly task: Task;
  readonly projectName: string | null;
  readonly boardOrder: string | null;
};

export type SubtaskSummary = {
  readonly total: number;
  readonly done: number;
};

// Résultat borné d'une section, d'un jour ou d'une colonne : `rows` est limité
// par l'appelant, `count` et `estimateMinutes` portent le total réel calculé en
// base. Une vue de 10 000 tâches ne sérialise donc jamais 10 000 cartes.
export type ViewBucket = {
  readonly rows: readonly ViewTaskRow[];
  readonly count: number;
  readonly estimateMinutes: number;
};

export const EMPTY_VIEW_BUCKET: ViewBucket = { rows: [], count: 0, estimateMinutes: 0 };

// Port du module : le service des vues ne connaît pas Prisma (N-1/N-2).
export interface ViewsRepository {
  // Tâches de premier niveau utiles à une fenêtre de dates : échéances de la
  // fenêtre, retards actifs, épinglées, tâches en cours, accomplies dans la
  // fenêtre et séries récurrentes démarrées avant elle. Utilisé par le
  // calendrier, dont les occurrences virtuelles se calculent hors SQL.
  tasksForWindow(
    workspaceId: string,
    from: string,
    to: string,
  ): Promise<readonly ViewTaskRow[]>;
  // Aujourd'hui (RF-31) : une requête bornée + un agrégat par section.
  todayBuckets(
    workspaceId: string,
    date: string,
    horizon: string,
    limit: number,
  ): Promise<ReadonlyMap<TodaySectionKey, ViewBucket>>;
  // Prochain (RF-32) : un agrégat groupé par jour + une requête bornée par jour.
  upcomingBuckets(
    workspaceId: string,
    from: string,
    to: string,
    limit: number,
  ): Promise<ReadonlyMap<string, ViewBucket>>;
  // Kanban (RF-34) : un agrégat par statut + une requête bornée par colonne.
  kanbanBuckets(
    workspaceId: string,
    projectId: string,
    limit: number,
  ): Promise<ReadonlyMap<KanbanStatus, ViewBucket>>;
  subtasks(
    workspaceId: string,
    parentIds: readonly string[],
  ): Promise<ReadonlyMap<string, SubtaskSummary>>;
  findProject(workspaceId: string, projectId: string): Promise<Project | undefined>;
}

export const VIEWS_REPOSITORY = "VIEWS_REPOSITORY";
