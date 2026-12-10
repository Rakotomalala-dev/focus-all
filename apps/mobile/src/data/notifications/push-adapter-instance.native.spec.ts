import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ expoGo: true }));

vi.mock("expo", () => ({
  isRunningInExpoGo: () => state.expoGo,
}));

const notifications = vi.hoisted(() => ({
  getExpoPushTokenAsync: vi.fn(async () => ({ data: "ExponentPushToken[abc]" })),
  getPermissionsAsync: vi.fn(async () => ({ status: "granted", granted: true })),
  requestPermissionsAsync: vi.fn(async () => ({ status: "granted", granted: true })),
  setNotificationHandler: vi.fn(),
  setNotificationChannelAsync: vi.fn(async () => null),
  scheduleNotificationAsync: vi.fn(async () => "notification-1"),
  cancelAllScheduledNotificationsAsync: vi.fn(async () => undefined),
  getAllScheduledNotificationsAsync: vi.fn(async () => []),
  cancelScheduledNotificationAsync: vi.fn(async () => undefined),
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: "date" },
}));

vi.mock("expo-notifications", () => notifications);
vi.mock("../../i18n", () => ({ default: { t: (key: string) => key } }));

import { notificationScheduler } from "./notification-scheduler-instance.native";
import { platformPushAdapter } from "./push-adapter-instance.native";

const plan = {
  triggerAt: "2026-12-11T08:00:00.000Z",
  scheduledFor: "2026-12-11T08:00:00.000Z",
  offsetMinutes: 10,
  postponed: false,
};

describe("platformPushAdapter (natif)", () => {
  beforeEach(() => {
    notifications.getExpoPushTokenAsync.mockClear();
    notifications.scheduleNotificationAsync.mockClear();
  });

  it("ne demande aucun jeton dans Expo Go", async () => {
    state.expoGo = true;

    await expect(platformPushAdapter.getExpoPushToken()).resolves.toBeNull();
    expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
  });

  it("demande le jeton hors Expo Go", async () => {
    state.expoGo = false;

    await expect(platformPushAdapter.getExpoPushToken()).resolves.toBe(
      "ExponentPushToken[abc]",
    );
    expect(notifications.getExpoPushTokenAsync).toHaveBeenCalledTimes(1);
  });

  it("planifie la notification locale même dans Expo Go", async () => {
    state.expoGo = true;
    await platformPushAdapter.getExpoPushToken();

    const scheduled = await notificationScheduler.schedule({
      taskId: "11111111-1111-7111-8111-111111111111",
      title: "Tâche",
      body: "Rappel",
      postponedBody: "Rappel décalé",
      plans: [plan],
    });

    expect(scheduled).toBe(1);
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({ body: "Rappel" }),
        trigger: expect.objectContaining({ date: new Date(plan.scheduledFor) }),
      }),
    );
  });
});
