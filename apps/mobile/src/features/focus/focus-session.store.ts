import type { FocusPhase } from "@focus/contracts";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { focusSessionRepository } from "../../data/focus/focus-session-repository-instance";
import { focusNotificationScheduler } from "../../data/focus/focus-notification-scheduler";
import {
  DEFAULT_FOCUS_DURATIONS,
  clampDuration,
  durationForPhase,
  hasCycleElapsed,
  nextPhaseAfter,
  type FocusDurations,
} from "./focus-timer";

export type { FocusPhase };

// RF-40 — source de vérité : startedAt + plannedSeconds + phase. Le temps
// restant se recalcule depuis l'horodatage (suspension, changement d'heure) ;
// aucun compteur n'est décrémenté.

export type FocusSessionState = {
  /** Date de début du cycle en cours (null si pas de session active). */
  startedAt: number | null;
  /** Durée planifiée en secondes (null si pas de session active). */
  plannedSeconds: number | null;
  /** Phase courante : FOCUS, SHORT_BREAK ou LONG_BREAK. */
  phase: FocusPhase | null;
  /** True si le dernier cycle est allé au bout. */
  completed: boolean;
  /** ID de la session backend (pour enregistrer actualSeconds). */
  backendSessionId: string | null;
  /** Tâche liée au cycle courant (RF-40). */
  taskId: string | null;
  /** Cycles de concentration terminés, base du rythme 4 cycles → pause longue. */
  focusCyclesCompleted: number;
  /** Dernière phase terminée : détermine la phase proposée ensuite. */
  lastCompletedPhase: FocusPhase | null;
  /** Durées configurées par l'utilisateur. */
  durations: FocusDurations;
  /** Identifiant de la notification locale de fin, pour pouvoir l'annuler. */
  notificationId: string | null;
  /** Démarre un cycle ; la durée vient des préférences. */
  start: (options?: { readonly phase?: FocusPhase; readonly taskId?: string | null }) => void;
  /** Termine le cycle en cours et enregistre le temps réel. */
  complete: (actualSeconds?: number) => void;
  /** Interrompt le cycle en cours : enregistré `completed: false`. */
  abandon: () => void;
  /** Démarre la phase suivante (pause courte/longue ou concentration). */
  nextPhase: () => void;
  /** Revient à zéro : cycle interrompu, compteur et tâche effacés. */
  reset: () => void;
  /** Clôture le cycle si son échéance est atteinte, sans dépendre d'un écran. */
  settleExpiredCycle: () => void;
  /** Met à jour les durées (bornées entre 1 et 240 minutes). */
  setDurations: (input: Partial<FocusDurations>) => void;
};

type IdleState = Pick<
  FocusSessionState,
  | "startedAt"
  | "plannedSeconds"
  | "phase"
  | "completed"
  | "backendSessionId"
  | "notificationId"
>;

const IDLE: IdleState = {
  startedAt: null,
  plannedSeconds: null,
  phase: null,
  completed: false,
  backendSessionId: null,
  notificationId: null,
};

function elapsedBetween(startedAt: number): number {
  return Math.max(0, Math.round((Date.now() - startedAt) / 1000));
}

// Le backend reste la trace durable des cycles : une clôture ne doit jamais
// empêcher l'interface de répondre (même choix que le reste du store).
function closeSession(
  sessionId: string,
  actualSeconds: number,
  completed: boolean,
): void {
  focusSessionRepository
    .update(sessionId, {
      actualSeconds,
      completed,
      endedAt: new Date().toISOString(),
    })
    .catch(() => undefined);
}

function cancelScheduledNotification(identifier: string | null): void {
  if (identifier === null) return;
  void focusNotificationScheduler.cancel(identifier).catch(() => undefined);
}

/** Clôture comme interrompu le cycle encore ouvert, s'il y en a un. */
function interruptOpenSession(state: FocusSessionState): void {
  if (state.backendSessionId !== null && state.startedAt !== null) {
    closeSession(state.backendSessionId, elapsedBetween(state.startedAt), false);
  }
  cancelScheduledNotification(state.notificationId);
}

export const useFocusSessionStore = create<FocusSessionState>()(
  persist(
    (set, get) => ({
      ...IDLE,
      taskId: null,
      focusCyclesCompleted: 0,
      lastCompletedPhase: null,
      durations: DEFAULT_FOCUS_DURATIONS,

      start: (options) => {
        const current = get();
        const phase = options?.phase ?? "FOCUS";
        // Un cycle encore ouvert est clôturé comme interrompu avant d'en ouvrir
        // un nouveau : jamais de session serveur laissée ouverte (RF-40).
        interruptOpenSession(current);

        const plannedSeconds = durationForPhase(phase, current.durations);
        const taskId = options?.taskId === undefined ? current.taskId : options.taskId;

        set({ ...IDLE, startedAt: Date.now(), plannedSeconds, phase, taskId });

        focusSessionRepository
          .create({
            plannedSeconds,
            phase,
            ...(taskId === null ? {} : { taskId }),
          })
          .then((session) => {
            set({ backendSessionId: session.id });
          })
          .catch(() => undefined);

        focusNotificationScheduler
          .schedule({ phase, plannedSeconds })
          .then((identifier) => {
            if (get().startedAt !== null) {
              set({ notificationId: identifier });
            }
          })
          .catch(() => undefined);
      },

      complete: (actualSeconds) => {
        const current = get();
        // Fin automatique et clic peuvent arriver dans le même rendu : un seul
        // des deux doit clôturer le cycle.
        if (current.startedAt === null || current.phase === null) return;

        if (current.backendSessionId !== null) {
          closeSession(
            current.backendSessionId,
            actualSeconds ?? elapsedBetween(current.startedAt),
            true,
          );
        }
        cancelScheduledNotification(current.notificationId);

        set({
          ...IDLE,
          completed: true,
          lastCompletedPhase: current.phase,
          focusCyclesCompleted:
            current.phase === "FOCUS"
              ? current.focusCyclesCompleted + 1
              : current.focusCyclesCompleted,
        });
      },

      abandon: () => {
        const current = get();
        if (current.startedAt === null) return;
        interruptOpenSession(current);
        set({ ...IDLE, lastCompletedPhase: null });
      },

      nextPhase: () => {
        const { lastCompletedPhase, focusCyclesCompleted } = get();
        get().start({ phase: nextPhaseAfter(lastCompletedPhase, focusCyclesCompleted) });
      },

      settleExpiredCycle: () => {
        const { startedAt, plannedSeconds } = get();
        if (plannedSeconds === null || !hasCycleElapsed(startedAt, plannedSeconds, Date.now())) {
          return;
        }
        // La durée planifiée est le temps réellement concentré : le cycle a été
        // jusqu'à son échéance, quel que soit le moment où on le constate.
        get().complete(plannedSeconds);
      },

      reset: () => {
        interruptOpenSession(get());
        set({
          ...IDLE,
          lastCompletedPhase: null,
          taskId: null,
          focusCyclesCompleted: 0,
        });
      },

      setDurations: (input) => {
        const current = get().durations;
        set({
          durations: {
            focusSeconds: clampDuration(input.focusSeconds ?? current.focusSeconds),
            shortBreakSeconds: clampDuration(
              input.shortBreakSeconds ?? current.shortBreakSeconds,
            ),
            longBreakSeconds: clampDuration(input.longBreakSeconds ?? current.longBreakSeconds),
          },
        });
      },
    }),
    {
      name: "focus-session-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        startedAt: state.startedAt,
        plannedSeconds: state.plannedSeconds,
        phase: state.phase,
        completed: state.completed,
        backendSessionId: state.backendSessionId,
        taskId: state.taskId,
        focusCyclesCompleted: state.focusCyclesCompleted,
        lastCompletedPhase: state.lastCompletedPhase,
        durations: state.durations,
        notificationId: state.notificationId,
      }),
    },
  ),
);
