import type * as ExpoNotifications from "expo-notifications";
import { Platform } from "react-native";
import type { FocusNotificationScheduler } from "./focus-notification-scheduler";
import i18n from "../../i18n";

// RF-40 — la notification de fin de cycle est locale : elle doit partir même
// si l'application est en arrière-plan ou tuée. `expo-notifications` est chargé
// dynamiquement pour que les tests sous Node (sans module natif) n'échouent pas.
const FOCUS_CHANNEL_ID = "focus";

async function notificationsModule(): Promise<typeof ExpoNotifications | null> {
  try {
    return await import("expo-notifications");
  } catch {
    return null;
  }
}

async function ensurePermission(notifications: typeof ExpoNotifications): Promise<boolean> {
  try {
    const current = await notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await notifications.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

export const focusNotificationScheduler: FocusNotificationScheduler = {
  schedule: async ({ phase, plannedSeconds }) => {
    const notifications = await notificationsModule();
    if (notifications === null) return null;
    if (!(await ensurePermission(notifications))) return null;

    try {
      if (Platform.OS === "android") {
        // Canal créé à la première planification ; un identifiant déjà existant
        // est simplement remplacé côté Android.
        await notifications.setNotificationChannelAsync(FOCUS_CHANNEL_ID, {
          name: i18n.t("focus.notificationChannel"),
          importance: notifications.AndroidImportance.HIGH,
          sound: "default",
        });
      }
      return await notifications.scheduleNotificationAsync({
        content: {
          title: i18n.t("focus.notificationTitle"),
          body: i18n.t(
            phase === "FOCUS" ? "focus.notificationFocusBody" : "focus.notificationBreakBody",
          ),
          data: { kind: "focus" },
        },
        trigger: {
          type: notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(Date.now() + plannedSeconds * 1000),
          channelId: FOCUS_CHANNEL_ID,
        },
      });
    } catch {
      return null;
    }
  },

  cancel: async (identifier) => {
    if (identifier === null) return;
    const notifications = await notificationsModule();
    if (notifications === null) return;
    try {
      await notifications.cancelScheduledNotificationAsync(identifier);
    } catch {
      return;
    }
  },
};
