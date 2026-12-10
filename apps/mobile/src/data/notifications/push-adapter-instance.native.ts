import { isRunningInExpoGo } from "expo";
import * as Notifications from "expo-notifications";
import type { PushAdapter, PushPermission } from "./push-registration";

function toPermission(status: string): PushPermission {
  if (status === "granted" || status === "denied") return status;
  return "undetermined";
}

export const platformPushAdapter: PushAdapter = {
  getPermission: async () => toPermission((await Notifications.getPermissionsAsync()).status),

  requestPermission: async () =>
    toPermission((await Notifications.requestPermissionsAsync()).status),

  getExpoPushToken: async () => {
    // Expo Go retire le push distant en SDK 53 : inutile de demander un jeton
    // qui ne servira pas. La notification locale, elle, reste planifiée.
    if (isRunningInExpoGo()) return null;
    try {
      const { data } = await Notifications.getExpoPushTokenAsync();
      return data;
    } catch {
      // Simulateur, Expo Go sans projet EAS ou service indisponible : le push
      // n'est pas disponible, la notification locale reste planifiée.
      return null;
    }
  },
};
