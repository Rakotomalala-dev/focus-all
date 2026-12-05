import type { FocusPhase } from "@focus/contracts";
import i18n from "../../i18n";
import { focusNotificationBodyKey } from "./focus-notification-content";
import {
  cancelLocalNotification,
  scheduleLocalNotification,
} from "../notifications/local-notification";

// RF-40 — notification locale de fin de cycle Web/Desktop. Le mobile utilise
// `.native.ts` (expo-notifications, qui survit à la mise en arrière-plan) ; ici
// la notification part tant que l'application tourne, via le service worker ou
// la commande native Tauri.
export type FocusNotificationInput = {
  readonly phase: FocusPhase;
  readonly plannedSeconds: number;
};

export type FocusNotificationScheduler = {
  /** Renvoie l'identifiant planifié, ou `null` si rien n'a été planifié. */
  readonly schedule: (input: FocusNotificationInput) => Promise<string | null>;
  readonly cancel: (identifier: string | null) => Promise<void>;
};

export const focusNotificationScheduler: FocusNotificationScheduler = {
  schedule: ({ phase, plannedSeconds }) =>
    scheduleLocalNotification({
      title: i18n.t("focus.notificationTitle"),
      body: i18n.t(focusNotificationBodyKey(phase)),
      tag: "focus",
      delaySeconds: plannedSeconds,
    }),

  cancel: (identifier) => cancelLocalNotification(identifier),
};
