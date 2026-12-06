import { focusSessionSchema, taskSchema, timeEntrySchema } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import { computePeriodStats, computeTaskStats } from "./stats";

const NOW = new Date("2026-12-03T10:00:00.000Z");
const PROJECT_ID = "018f3b3c-1a2b-7c3d-8e4f-0000000000aa";
const USER_ID = "018f3b3c-1a2b-7c3d-8e4f-0000000000bb";

let sequence = 0;
function uuid(): string {
  sequence += 1;
  return `018f3b3c-1a2b-7c3d-8e4f-${String(sequence).padStart(12, "0")}`;
}

function buildTask(overrides: Record<string, unknown> = {}) {
  return taskSchema.parse({
    id: uuid(),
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

function buildEntry(taskId: string, startedAt: string, durationSeconds: number) {
  return timeEntrySchema.parse({
    id: uuid(),
    userId: USER_ID,
    taskId,
    startedAt,
    endedAt: startedAt,
    durationSeconds,
    source: "TIMER",
    createdAt: startedAt,
    updatedAt: startedAt,
  });
}

function buildSession(phase: "FOCUS" | "SHORT_BREAK", startedAt: string, actualSeconds: number) {
  return focusSessionSchema.parse({
    id: uuid(),
    userId: USER_ID,
    taskId: null,
    phase,
    plannedSeconds: 1500,
    actualSeconds,
    startedAt,
    endedAt: startedAt,
    completed: true,
    createdAt: startedAt,
    updatedAt: startedAt,
  });
}

describe("computePeriodStats (RF-44)", () => {
  it("compte les tâches terminées et créées sur la période", () => {
    const tasks = [
      buildTask({ completedAt: "2026-12-02T15:00:00.000Z" }),
      buildTask({ completedAt: "2026-12-03T08:00:00.000Z" }),
      buildTask({ createdAt: "2026-12-01T08:00:00.000Z" }),
      // Hors fenêtre de 7 jours (depuis le 27/11) et non terminée.
      buildTask({ createdAt: "2026-11-20T08:00:00.000Z" }),
    ];

    const stats = computePeriodStats({
      tasks,
      timeEntries: [],
      focusSessions: [],
      range: 7,
      now: NOW,
    });

    expect(stats.from).toBe("2026-11-27");
    expect(stats.to).toBe("2026-12-03");
    expect(stats.days).toHaveLength(7);
    expect(stats.completedCount).toBe(2);
    expect(stats.createdCount).toBe(1);
    expect(stats.days.find((day) => day.date === "2026-12-02")?.completedCount).toBe(1);
  });

  it("répartit par projet et par priorité sans les tâches annulées", () => {
    const tasks = [
      buildTask({ projectId: PROJECT_ID, priority: "HIGH" }),
      buildTask({ projectId: PROJECT_ID, priority: "NONE" }),
      buildTask({ priority: "LOW" }),
      buildTask({ projectId: PROJECT_ID, status: "CANCELLED", priority: "URGENT" }),
    ];

    const stats = computePeriodStats({
      tasks,
      timeEntries: [],
      focusSessions: [],
      range: 7,
      now: NOW,
    });

    expect(stats.byProject).toEqual([
      { projectId: PROJECT_ID, count: 2 },
      { projectId: null, count: 1 },
    ]);
    expect(stats.byPriority).toEqual([
      { priority: "HIGH", count: 1 },
      { priority: "NONE", count: 1 },
      { priority: "LOW", count: 1 },
    ]);
  });

  it("calcule le taux de respect des échéances", () => {
    const tasks = [
      buildTask({ completedAt: "2026-12-02T15:00:00.000Z", dueDate: "2026-12-02" }),
      buildTask({ completedAt: "2026-12-03T09:00:00.000Z", dueDate: "2026-12-01" }),
      buildTask({ completedAt: "2026-12-03T09:00:00.000Z" }),
    ];

    const stats = computePeriodStats({
      tasks,
      timeEntries: [],
      focusSessions: [],
      range: 7,
      now: NOW,
    });

    expect(stats.deadlines).toEqual({ onTime: 1, total: 2, rate: 50 });
  });

  it("compare le temps estimé et le temps réellement suivi", () => {
    const tracked = buildTask({ estimateMinutes: 30 });
    const untracked = buildTask({ estimateMinutes: 60 });
    const entries = [
      buildEntry(tracked.id, "2026-12-02T09:00:00.000Z", 600),
      buildEntry(tracked.id, "2026-12-02T10:00:00.000Z", 300),
      buildEntry(untracked.id, "2026-11-10T10:00:00.000Z", 1200),
    ];

    const stats = computePeriodStats({
      tasks: [tracked, untracked],
      timeEntries: entries,
      focusSessions: [],
      range: 7,
      now: NOW,
    });

    expect(stats.trackedSeconds).toBe(900);
    expect(stats.estimateMinutes).toBe(30);
  });

  it("ne compte que les phases de concentration de la période", () => {
    const sessions = [
      buildSession("FOCUS", "2026-12-02T09:00:00.000Z", 1500),
      buildSession("SHORT_BREAK", "2026-12-02T09:30:00.000Z", 300),
      buildSession("FOCUS", "2026-11-01T09:00:00.000Z", 1500),
    ];

    const stats = computePeriodStats({
      tasks: [],
      timeEntries: [],
      focusSessions: sessions,
      range: 7,
      now: NOW,
    });

    expect(stats.focusedSeconds).toBe(1500);
  });
});

describe("computeTaskStats (RF-44)", () => {
  it("compte les statuts et les retards ouverts", () => {
    const tasks = [
      buildTask({ status: "TODO", dueDate: "2026-12-01" }),
      buildTask({ status: "IN_PROGRESS" }),
      buildTask({ status: "DONE", dueDate: "2026-12-01" }),
      buildTask({ status: "CANCELLED", dueDate: "2026-12-01" }),
    ];

    expect(computeTaskStats(tasks, NOW)).toEqual({
      total: 4,
      todo: 1,
      inProgress: 1,
      done: 1,
      cancelled: 1,
      overdue: 1,
    });
  });
});
