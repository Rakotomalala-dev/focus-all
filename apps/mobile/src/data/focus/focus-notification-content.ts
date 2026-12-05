import type { FocusPhase } from "@focus/contracts";

export type FocusNotificationBodyKey =
  | "focus.notificationFocusBody"
  | "focus.notificationBreakBody";

// RF-40 : un cycle de concentration annonce la pause, une pause annonce la
// reprise. La règle est partagée par le Web/Tauri et le natif.
export function focusNotificationBodyKey(phase: FocusPhase): FocusNotificationBodyKey {
  return phase === "FOCUS" ? "focus.notificationFocusBody" : "focus.notificationBreakBody";
}
