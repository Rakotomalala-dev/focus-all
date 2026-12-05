import type { ReminderScheduler } from "./reminder-sync";
import {
  cancelLocalNotification,
  scheduleLocalNotification,
} from "./local-notification";

// RF-50 — rappels Web/Desktop. Les notifications sont planifiées localement :
// tant que l'application tourne, chaque échéance est délivrée par le service
// worker (Web) ou par Tauri (bureau). Un rappel déjà échu n'est jamais replanifié
// par `planLocalReminders`.
const scheduledByTask = new Map<string, string[]>();

async function cancelTask(taskId: string): Promise<void> {
  const identifiers = scheduledByTask.get(taskId) ?? [];
  scheduledByTask.delete(taskId);
  await Promise.all(identifiers.map((identifier) => cancelLocalNotification(identifier)));
}

export const notificationScheduler: ReminderScheduler = {
  cancelAll: async () => {
    const taskIds = [...scheduledByTask.keys()];
    await Promise.all(taskIds.map((taskId) => cancelTask(taskId)));
  },

  cancelTask,

  schedule: async ({ taskId, title, body, postponedBody, plans }) => {
    await cancelTask(taskId);
    const identifiers: string[] = [];

    for (const plan of plans) {
      const delaySeconds = Math.max(
        0,
        Math.round((new Date(plan.scheduledFor).getTime() - Date.now()) / 1000),
      );
      const identifier = await scheduleLocalNotification({
        title,
        body: plan.postponed ? postponedBody : body,
        tag: taskId,
        taskId,
        delaySeconds,
      });
      if (identifier !== null) {
        identifiers.push(identifier);
      }
    }

    if (identifiers.length > 0) {
      scheduledByTask.set(taskId, identifiers);
    }
    return identifiers.length;
  },
};
