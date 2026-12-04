import type { FocusSession, Task, TaskPriority, TimeEntry } from "@focus/contracts";

// RF-44 — les statistiques sont calculées à la lecture depuis les entités
// existantes : aucun compteur dénormalisé, aucune table dédiée.
export type StatsRange = 7 | 30;

export type DailyStats = {
  readonly date: string;
  readonly completedCount: number;
  readonly createdCount: number;
};

export type TaskStats = {
  readonly total: number;
  readonly todo: number;
  readonly inProgress: number;
  readonly done: number;
  readonly cancelled: number;
  readonly overdue: number;
};

export type DeadlineStats = {
  readonly onTime: number;
  readonly total: number;
  /** `null` quand aucune tâche terminée n'a d'échéance. */
  readonly rate: number | null;
};

export type PeriodStats = {
  readonly range: StatsRange;
  readonly from: string;
  readonly to: string;
  readonly days: readonly DailyStats[];
  readonly completedCount: number;
  readonly createdCount: number;
  readonly trackedSeconds: number;
  readonly focusedSeconds: number;
  readonly estimateMinutes: number;
  readonly byProject: readonly { readonly projectId: string | null; readonly count: number }[];
  readonly byPriority: readonly { readonly priority: TaskPriority; readonly count: number }[];
  readonly deadlines: DeadlineStats;
};

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function dayOf(iso: string): string {
  return iso.slice(0, 10);
}

function isBetween(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}

export function computeDailyStats(tasks: readonly Task[], date: string): DailyStats {
  let completedCount = 0;
  let createdCount = 0;

  for (const task of tasks) {
    if (task.completedAt !== null && dayOf(task.completedAt) === date) {
      completedCount += 1;
    }
    if (dayOf(task.createdAt) === date) {
      createdCount += 1;
    }
  }

  return { date, completedCount, createdCount };
}

export function computeTaskStats(tasks: readonly Task[], now: Date = new Date()): TaskStats {
  const stats = { total: tasks.length, todo: 0, inProgress: 0, done: 0, cancelled: 0, overdue: 0 };
  const today = now.toISOString().slice(0, 10);
  const counters = { ...stats };

  for (const task of tasks) {
    switch (task.status) {
      case "TODO":
        counters.todo += 1;
        break;
      case "IN_PROGRESS":
        counters.inProgress += 1;
        break;
      case "DONE":
        counters.done += 1;
        break;
      case "CANCELLED":
        counters.cancelled += 1;
        break;
    }

    // Une échéance dépassée compte même quand l'heure n'est pas renseignée.
    if (
      task.status !== "DONE" &&
      task.status !== "CANCELLED" &&
      task.dueDate !== undefined &&
      task.dueDate < today
    ) {
      counters.overdue += 1;
    }
  }

  return counters;
}

export type PeriodStatsInput = {
  readonly tasks: readonly Task[];
  readonly timeEntries: readonly TimeEntry[];
  readonly focusSessions: readonly FocusSession[];
  readonly range: StatsRange;
  readonly now?: Date;
};

export function computePeriodStats({
  tasks,
  timeEntries,
  focusSessions,
  range,
  now = new Date(),
}: PeriodStatsInput): PeriodStats {
  const to = now.toISOString().slice(0, 10);
  const from = addDays(to, -(range - 1));

  const days: DailyStats[] = [];
  for (let index = 0; index < range; index += 1) {
    days.push(computeDailyStats(tasks, addDays(from, index)));
  }

  const completed = tasks.filter(
    (task) => task.completedAt !== null && isBetween(dayOf(task.completedAt), from, to),
  );
  const created = tasks.filter((task) => isBetween(dayOf(task.createdAt), from, to));
  const entries = timeEntries.filter((entry) => isBetween(dayOf(entry.startedAt), from, to));

  const trackedSeconds = entries.reduce((sum, entry) => sum + entry.durationSeconds, 0);

  // Temps de concentration : seules les phases de concentration comptent, une
  // pause n'est pas du travail concentré.
  const focusedSeconds = focusSessions
    .filter((session) => session.phase === "FOCUS" && isBetween(dayOf(session.startedAt), from, to))
    .reduce((sum, session) => sum + session.actualSeconds, 0);

  // Estimé vs réel sur le même périmètre : les tâches effectivement suivies
  // pendant la période.
  const trackedTaskIds = new Set(entries.map((entry) => entry.taskId));
  const estimateMinutes = tasks
    .filter((task) => trackedTaskIds.has(task.id))
    .reduce((sum, task) => sum + (task.estimateMinutes ?? 0), 0);

  const projectCounts = new Map<string | null, number>();
  const priorityCounts = new Map<TaskPriority, number>();
  for (const task of tasks) {
    // Une tâche annulée n'est pas du travail à répartir.
    if (task.status === "CANCELLED") continue;
    const projectKey = task.projectId ?? null;
    projectCounts.set(projectKey, (projectCounts.get(projectKey) ?? 0) + 1);
    priorityCounts.set(task.priority, (priorityCounts.get(task.priority) ?? 0) + 1);
  }

  const completedWithDueDate = tasks.filter(
    (task): task is Task & { readonly dueDate: string } =>
      task.completedAt !== null && task.dueDate !== undefined,
  );
  const onTime = completedWithDueDate.filter(
    (task) => dayOf(task.completedAt ?? "") <= task.dueDate,
  ).length;

  return {
    range,
    from,
    to,
    days,
    completedCount: completed.length,
    createdCount: created.length,
    trackedSeconds,
    focusedSeconds,
    estimateMinutes,
    byProject: [...projectCounts.entries()]
      .map(([projectId, count]) => ({ projectId, count }))
      .sort((left, right) => right.count - left.count),
    byPriority: [...priorityCounts.entries()]
      .map(([priority, count]) => ({ priority, count }))
      .sort((left, right) => right.count - left.count),
    deadlines: {
      onTime,
      total: completedWithDueDate.length,
      rate:
        completedWithDueDate.length === 0
          ? null
          : Math.round((onTime / completedWithDueDate.length) * 100),
    },
  };
}
