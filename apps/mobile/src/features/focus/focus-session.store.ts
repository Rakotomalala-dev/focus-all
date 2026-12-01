import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { focusSessionRepository } from "../../data/focus/focus-session-repository-instance";

// RF-40 — Mode concentration (Pomodoro) — V1.1.
// Source de vérité : startedAt + plannedSeconds + phase.
// Le temps restant se calcule à l'affichage : Date.now() - startedAt.
// Cela survit à la suspension de l'app et aux changements d'heure.
// Jamais stocker setInterval comme source de vérité.

export type FocusPhase = "FOCUS" | "SHORT_BREAK" | "LONG_BREAK";

export type FocusSessionState = {
  /** Date de début du cycle en cours (null si pas de session active). */
  startedAt: number | null;
  /** Durée planifiée en secondes (null si pas de session active). */
  plannedSeconds: number | null;
  /** Phase courante : FOCUS, SHORT_BREAK ou LONG_BREAK. */
  phase: FocusPhase | null;
  /** True si la session est marquée comme complétée. */
  completed: boolean;
  /** ID de la session backend (pour enregistrement actualSeconds). */
  backendSessionId: string | null;
  /** Reset complet de la session. */
  reset: () => void;
  /** Démarrer / reprendre une session. */
  start: (options: { plannedSeconds: number; phase?: FocusPhase; taskId?: string }) => void;
  /** Marquer la session comme complétée et enregistrer actualSeconds. */
  complete: (actualSeconds?: number) => void;
  /** Passer à la pause courte suivante. */
  nextPhase: () => void;
  /** Récupérer le temps écoulé en secondes. */
  elapsedSeconds: () => number;
};

export const useFocusSessionStore = create<FocusSessionState>()(
  persist(
    (set, get) => ({
      startedAt: null,
      plannedSeconds: null,
      phase: null,
      completed: false,
      backendSessionId: null,

      reset: () => {
        set({
          startedAt: null,
          plannedSeconds: null,
          phase: null,
          completed: false,
          backendSessionId: null,
        });
      },

      start: (options) => {
        const { plannedSeconds, phase = "FOCUS", taskId } = options;
        set({
          startedAt: Date.now(),
          plannedSeconds,
          phase,
          completed: false,
          backendSessionId: null,
        });

        // Crée la session backend de manière asynchrone
        focusSessionRepository
          .create({ plannedSeconds, phase, taskId })
          .then((session) => {
            set({ backendSessionId: session.id });
          })
          .catch(() => {
            // Silently ignore backend errors; session remains local
          });
      },

      complete: (actualSeconds) => {
        const startedAt = get().startedAt;
        const elapsed = actualSeconds ??
          (startedAt !== null
            ? Math.round((Date.now() - startedAt) / 1000)
            : 0);
        const sessionId = get().backendSessionId;

        // Enregistre actualSeconds côté backend
        if (sessionId !== null) {
          focusSessionRepository
            .update(sessionId, { actualSeconds: elapsed, completed: true, endedAt: new Date().toISOString() })
            .catch(() => {
              // Silently ignore backend errors
            });
        }

        set({
          startedAt: null,
          plannedSeconds: null,
          phase: null,
          completed: true,
          backendSessionId: null,
        });
      },

      nextPhase: () => {
        const phase = get().phase;
        if (phase === "FOCUS") {
          set({ phase: "SHORT_BREAK" });
        } else if (phase === "SHORT_BREAK") {
          set({ phase: "FOCUS" });
        }
        // Note: Long break would be triggered after N focus cycles,
        // managed at a higher level (e.g. component).
      },

      elapsedSeconds: () => {
        const startedAt = get().startedAt;
        if (startedAt === null) return 0;
        return Math.round((Date.now() - startedAt) / 1000);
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
      }),
    },
  ),
);
