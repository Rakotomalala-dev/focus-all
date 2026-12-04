import type { FocusPhase } from "@focus/contracts";

// RF-40 — notification locale de fin de cycle. Le Web n'embarque pas le module
// natif (RF-51 Web Push reste hors périmètre) : l'implémentation par défaut ne
// fait rien, Metro choisit `.native.ts` sur mobile.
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
  schedule: async () => null,
  cancel: async () => undefined,
};
