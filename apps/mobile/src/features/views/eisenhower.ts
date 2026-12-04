import type { Task, TaskPriority } from "@focus/contracts";

// RF-42 — la matrice est une vue calculée : urgent = échéance sous 48 h ou en
// retard, important = priorité haute ou urgente. Aucun champ dédié en base.
export const EISENHOWER_QUADRANTS = ["DO", "SCHEDULE", "DELEGATE", "ELIMINATE"] as const;
export type EisenhowerQuadrant = (typeof EISENHOWER_QUADRANTS)[number];

export const URGENT_HORIZON_DAYS = 2;

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function isOpenTask(task: Task): boolean {
  return task.status === "TODO" || task.status === "IN_PROGRESS";
}

export function isImportant(task: Task): boolean {
  return task.priority === "HIGH" || task.priority === "URGENT";
}

export function isUrgent(task: Task, today: string): boolean {
  return task.dueDate !== undefined && task.dueDate <= addDays(today, URGENT_HORIZON_DAYS);
}

export function quadrantOf(task: Task, today: string): EisenhowerQuadrant {
  const important = isImportant(task);
  const urgent = isUrgent(task, today);

  if (important && urgent) return "DO";
  if (important) return "SCHEDULE";
  if (urgent) return "DELEGATE";
  return "ELIMINATE";
}

export type QuadrantGroup = {
  readonly quadrant: EisenhowerQuadrant;
  readonly tasks: readonly Task[];
};

export function groupByQuadrant(
  tasks: readonly Task[],
  today: string,
): readonly QuadrantGroup[] {
  const open = tasks.filter(isOpenTask);
  return EISENHOWER_QUADRANTS.map((quadrant) => ({
    quadrant,
    tasks: open.filter((task) => quadrantOf(task, today) === quadrant),
  }));
}

// Le déplacement n'invente aucune donnée : il ne touche qu'aux deux champs qui
// définissent le quadrant (priorité et échéance), d'où la confirmation.
export type EisenhowerPatch = {
  readonly priority: TaskPriority;
  readonly dueDate: string | null;
};

export function patchForQuadrant(quadrant: EisenhowerQuadrant, today: string): EisenhowerPatch {
  switch (quadrant) {
    case "DO":
      return { priority: "HIGH", dueDate: today };
    case "SCHEDULE":
      return { priority: "HIGH", dueDate: null };
    case "DELEGATE":
      return { priority: "LOW", dueDate: today };
    case "ELIMINATE":
      return { priority: "LOW", dueDate: null };
  }
}
