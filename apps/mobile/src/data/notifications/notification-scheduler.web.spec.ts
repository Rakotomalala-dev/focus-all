import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  schedule: vi.fn(),
  cancel: vi.fn(),
}));

vi.mock("./local-notification", () => ({
  scheduleLocalNotification: mocks.schedule,
  cancelLocalNotification: mocks.cancel,
}));

import { notificationScheduler } from "./notification-scheduler-instance.web";

const basePlan = {
  triggerAt: "2026-12-05T09:00:00.000Z",
  scheduledFor: new Date(Date.now() + 60_000).toISOString(),
  offsetMinutes: 15,
  postponed: false,
};

describe("notificationScheduler (Web/Desktop)", () => {
  beforeEach(() => {
    mocks.schedule.mockReset();
    mocks.cancel.mockReset();
    mocks.schedule.mockResolvedValue("web:1");
    mocks.cancel.mockResolvedValue(undefined);
  });

  it("planifie chaque rappel avec le corps reporté quand la plage silencieuse s'applique", async () => {
    mocks.schedule
      .mockResolvedValueOnce("web:1")
      .mockResolvedValueOnce("web:2");

    const count = await notificationScheduler.schedule({
      taskId: "task-1",
      title: "Tâche",
      body: "Échéance proche",
      postponedBody: "Rappel reporté",
      plans: [basePlan, { ...basePlan, postponed: true }],
    });

    expect(count).toBe(2);
    expect(mocks.schedule).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ title: "Tâche", body: "Échéance proche", taskId: "task-1" }),
    );
    expect(mocks.schedule).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ body: "Rappel reporté" }),
    );
  });

  it("annule les notifications d'une tâche avant de replanifier", async () => {
    mocks.schedule.mockResolvedValueOnce("web:7");
    await notificationScheduler.schedule({
      taskId: "task-2",
      title: "Tâche",
      body: "Corps",
      postponedBody: "Reporté",
      plans: [basePlan],
    });

    await notificationScheduler.cancelTask("task-2");

    expect(mocks.cancel).toHaveBeenCalledWith("web:7");
  });

  it("annule toutes les tâches connues", async () => {
    mocks.schedule
      .mockResolvedValueOnce("web:1")
      .mockResolvedValueOnce("web:2");
    await notificationScheduler.schedule({
      taskId: "task-a",
      title: "A",
      body: "A",
      postponedBody: "A",
      plans: [basePlan],
    });
    await notificationScheduler.schedule({
      taskId: "task-b",
      title: "B",
      body: "B",
      postponedBody: "B",
      plans: [basePlan],
    });

    await notificationScheduler.cancelAll();

    expect(mocks.cancel).toHaveBeenCalledWith("web:1");
    expect(mocks.cancel).toHaveBeenCalledWith("web:2");
  });
});
