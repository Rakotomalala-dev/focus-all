import {
  getNotificationPermission,
  prepareNotificationChannel,
  requestNotificationPermission,
} from "./local-notification";
import type { PushAdapter } from "./push-registration";

// RF-51 — Web/Desktop : la permission vient du navigateur (Notification API)
// ou du système via Tauri ; aucun jeton Expo Push n'existe sur ces plateformes,
// l'appareil est tout de même enregistré pour piloter ses notifications.
export const platformPushAdapter: PushAdapter = {
  getPermission: getNotificationPermission,

  requestPermission: requestNotificationPermission,

  prepare: prepareNotificationChannel,

  getExpoPushToken: async () => null,
};
