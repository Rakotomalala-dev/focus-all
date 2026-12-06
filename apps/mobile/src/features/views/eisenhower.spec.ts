import { taskSchema, type Task } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import { groupByQuadrant, isUrgent, patchForQuadrant, quadrantOf } from "./eisenhower";

const TODAY = "2026-12-03";

let sequence = 0;
function buildTask(overrides: Record<string, unknown> = {}): Task {
  sequence += 1;
  return taskSchema.parse({
    id: `018f3b3c-1a2b-7c3d-8e4f-${String(sequence).padStart(12, "0")}`,
    title: "Tâche",
    status: "TODO",
    completedAt: null,
    priority: "NONE",
    tagIds: [],
    reminders: [],
    reminderOffsets: [],
    recurrenceMode: "FIXED",
    pinned: false,
    sectionId: null,
    sortOrder: "a",
    version: 0,
    createdAt: "2026-11-25T09:00:00.000Z",
    updatedAt: "2026-11-25T09:00:00.000Z",
    ...overrides,
  });
}

describe("matrice d'Eisenhower (RF-42)", () => {
  it("tient l'urgence à une échéance sous 48 h ou dépassée", () => {
    expect(isUrgent(buildTask({ dueDate: "2026-12-01" }), TODAY)).toBe(true);
    expect(isUrgent(buildTask({ dueDate: "2026-12-05" }), TODAY)).toBe(true);
    expect(isUrgent(buildTask({ dueDate: "2026-12-06" }), TODAY)).toBe(false);
    expect(isUrgent(buildTask(), TODAY)).toBe(false);
  });

  it("place chaque combinaison dans le bon quadrant", () => {
    expect(quadrantOf(buildTask({ priority: "HIGH", dueDate: "2026-12-04" }), TODAY)).toBe("DO");
    expect(quadrantOf(buildTask({ priority: "URGENT", dueDate: "2026-12-20" }), TODAY)).toBe(
      "SCHEDULE",
    );
    expect(quadrantOf(buildTask({ priority: "MEDIUM", dueDate: "2026-12-04" }), TODAY)).toBe(
      "DELEGATE",
    );
    expect(quadrantOf(buildTask({ priority: "LOW" }), TODAY)).toBe("ELIMINATE");
  });

  it("ne classe que les tâches ouvertes", () => {
    const open = buildTask();
    const done = buildTask({ status: "DONE" });
    const cancelled = buildTask({ status: "CANCELLED" });

    const groups = groupByQuadrant([open, done, cancelled], TODAY);
    const total = groups.reduce((sum, group) => sum + group.tasks.length, 0);

    expect(total).toBe(1);
    expect(groups.find((group) => group.quadrant === "ELIMINATE")?.tasks).toEqual([open]);
  });

  it("déplace une carte en ne modifiant que priorité et échéance", () => {
    expect(patchForQuadrant("DO", TODAY)).toEqual({ priority: "HIGH", dueDate: TODAY });
    expect(patchForQuadrant("SCHEDULE", TODAY)).toEqual({ priority: "HIGH", dueDate: null });
    expect(patchForQuadrant("DELEGATE", TODAY)).toEqual({ priority: "LOW", dueDate: TODAY });
    expect(patchForQuadrant("ELIMINATE", TODAY)).toEqual({ priority: "LOW", dueDate: null });
  });
});
