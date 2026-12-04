import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOCUS_DURATIONS,
  MAX_DURATION_SECONDS,
  MIN_DURATION_SECONDS,
  clampDuration,
  cyclePosition,
  durationForPhase,
  formatClock,
  hasCycleElapsed,
  nextPhaseAfter,
} from "./focus-timer";

describe("focus-timer (RF-40)", () => {
  it("associe chaque phase à sa durée configurée", () => {
    const durations = { focusSeconds: 1800, shortBreakSeconds: 240, longBreakSeconds: 1200 };

    expect(durationForPhase("FOCUS", durations)).toBe(1800);
    expect(durationForPhase("SHORT_BREAK", durations)).toBe(240);
    expect(durationForPhase("LONG_BREAK", durations)).toBe(1200);
    expect(DEFAULT_FOCUS_DURATIONS).toEqual({
      focusSeconds: 1500,
      shortBreakSeconds: 300,
      longBreakSeconds: 900,
    });
  });

  it("borne les durées entre 1 minute et 4 heures", () => {
    expect(clampDuration(0)).toBe(MIN_DURATION_SECONDS);
    expect(clampDuration(Number.NaN)).toBe(MIN_DURATION_SECONDS);
    expect(clampDuration(9_999_999)).toBe(MAX_DURATION_SECONDS);
    expect(clampDuration(90.4)).toBe(90);
  });

  it("propose une pause courte après le premier cycle de concentration", () => {
    expect(nextPhaseAfter("FOCUS", 1)).toBe("SHORT_BREAK");
    expect(nextPhaseAfter("FOCUS", 2)).toBe("SHORT_BREAK");
    expect(nextPhaseAfter("FOCUS", 3)).toBe("SHORT_BREAK");
  });

  it("propose une pause longue après le quatrième cycle, puis toutes les 4", () => {
    expect(nextPhaseAfter("FOCUS", 4)).toBe("LONG_BREAK");
    expect(nextPhaseAfter("FOCUS", 8)).toBe("LONG_BREAK");
    expect(nextPhaseAfter("FOCUS", 5)).toBe("SHORT_BREAK");
  });

  it("revient à la concentration après une pause", () => {
    expect(nextPhaseAfter("SHORT_BREAK", 1)).toBe("FOCUS");
    expect(nextPhaseAfter("LONG_BREAK", 4)).toBe("FOCUS");
    expect(nextPhaseAfter(null, 0)).toBe("FOCUS");
  });

  it("positionne le cycle en cours dans le rythme de quatre", () => {
    expect(cyclePosition(0)).toBe(1);
    expect(cyclePosition(1)).toBe(2);
    expect(cyclePosition(3)).toBe(4);
    expect(cyclePosition(4)).toBe(1);
  });

  it("détecte la fin de cycle à l'échéance planifiée", () => {
    const startedAt = 1_000_000;

    expect(hasCycleElapsed(startedAt, 1500, startedAt + 1_499_000)).toBe(false);
    expect(hasCycleElapsed(startedAt, 1500, startedAt + 1_500_000)).toBe(true);
    expect(hasCycleElapsed(startedAt, 1500, startedAt + 1_501_000)).toBe(true);
    expect(hasCycleElapsed(null, 1500, Date.now())).toBe(false);
    expect(hasCycleElapsed(startedAt, null, startedAt)).toBe(false);
  });

  it("formate le cadran en minutes/secondes", () => {
    expect(formatClock(1500)).toBe("25:00");
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(-10)).toBe("00:00");
  });
});
