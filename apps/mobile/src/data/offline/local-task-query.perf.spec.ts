import { taskListQuerySchema, type Task } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import { selectCachedTasks } from "./local-task-query";

// Mesure de performance hors ligne (RF-61) : la copie locale doit rester
// utilisable sur un compte chargé. Le seuil est une garde de régression, pas
// une promesse de temps de rendu : 10 000 tâches, filtre texte + tri.
const TASK_COUNT = 10_000;
const BUDGET_MS = 150;

function buildTasks(): readonly Task[] {
  return Array.from({ length: TASK_COUNT }, (_value, index) => ({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    title: index % 10 === 0 ? `Tâche urgente ${index}` : `Tâche ${index}`,
    ...(index % 3 === 0 ? { description: "description avec un mot clé" } : {}),
    status: index % 7 === 0 ? "DONE" : "TODO",
    completedAt: null,
    pinned: false,
    sectionId: null,
    sortOrder: String(index).padStart(6, "0"),
    version: 1,
    createdAt: "2026-11-25T09:00:00.000Z",
    updatedAt: "2026-11-25T09:00:00.000Z",
    priority: index % 5 === 0 ? "HIGH" : "NONE",
    tagIds: [],
    reminders: [],
    reminderOffsets: [],
    recurrenceMode: "FIXED",
  }));
}

describe("selectCachedTasks performance", () => {
  it("filtre et trie 10 000 tâches en moins de 150 ms", () => {
    const tasks = buildTasks();
    const query = taskListQuerySchema.parse({
      limit: 100,
      sort: "DUE_DATE",
      includeCompleted: true,
      q: "urgente",
    });

    // Préchauffe le JIT avant la mesure.
    selectCachedTasks(tasks, query, "2026-11-30");

    const started = performance.now();
    const page = selectCachedTasks(tasks, query, "2026-11-30");
    const elapsed = performance.now() - started;

    expect(page.items).toHaveLength(100);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });
});
