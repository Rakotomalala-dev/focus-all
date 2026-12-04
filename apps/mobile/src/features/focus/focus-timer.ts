import type { FocusPhase } from "@focus/contracts";

// RF-40 — plan de cycles pur, sans état ni effet : testable isolément.
export type FocusDurations = {
  readonly focusSeconds: number;
  readonly shortBreakSeconds: number;
  readonly longBreakSeconds: number;
};

export const FOCUS_CYCLES_BEFORE_LONG_BREAK = 4;
export const MIN_DURATION_SECONDS = 60;
export const MAX_DURATION_SECONDS = 240 * 60;

export const DEFAULT_FOCUS_DURATIONS: FocusDurations = {
  focusSeconds: 25 * 60,
  shortBreakSeconds: 5 * 60,
  longBreakSeconds: 15 * 60,
};

export function clampDuration(seconds: number): number {
  if (!Number.isFinite(seconds)) return MIN_DURATION_SECONDS;
  return Math.min(MAX_DURATION_SECONDS, Math.max(MIN_DURATION_SECONDS, Math.round(seconds)));
}

export function durationForPhase(phase: FocusPhase, durations: FocusDurations): number {
  switch (phase) {
    case "FOCUS":
      return durations.focusSeconds;
    case "SHORT_BREAK":
      return durations.shortBreakSeconds;
    case "LONG_BREAK":
      return durations.longBreakSeconds;
  }
}

/**
 * Phase suivante après un cycle terminé. Après le 4e cycle de concentration,
 * la pause longue remplace la pause courte (RF-40).
 */
export function nextPhaseAfter(
  lastPhase: FocusPhase | null,
  focusCyclesCompleted: number,
): FocusPhase {
  if (lastPhase !== "FOCUS") {
    return "FOCUS";
  }
  const isLongBreakDue =
    focusCyclesCompleted > 0 && focusCyclesCompleted % FOCUS_CYCLES_BEFORE_LONG_BREAK === 0;
  return isLongBreakDue ? "LONG_BREAK" : "SHORT_BREAK";
}

/**
 * Vrai quand la durée planifiée est écoulée : le cycle doit alors se terminer
 * sans attendre un clic (la notification de fin annonce la même échéance).
 */
export function hasCycleElapsed(
  startedAt: number | null,
  plannedSeconds: number | null,
  now: number,
): boolean {
  if (startedAt === null || plannedSeconds === null) return false;
  return now - startedAt >= plannedSeconds * 1000;
}

export function cyclePosition(focusCyclesCompleted: number): number {
  return (focusCyclesCompleted % FOCUS_CYCLES_BEFORE_LONG_BREAK) + 1;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
