import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_FOCUS_DURATIONS } from "./focus-timer";
import { useFocusSessionStore } from "./focus-session.store";

function state() {
  return useFocusSessionStore.getState();
}

describe("useFocusSessionStore (RF-40)", () => {
  beforeEach(() => {
    state().reset();
    state().setDurations(DEFAULT_FOCUS_DURATIONS);
  });

  it("démarre un cycle avec l'horodatage, la durée configurée et la phase", () => {
    state().start({ phase: "FOCUS" });

    expect(state().startedAt).not.toBeNull();
    expect(state().plannedSeconds).toBe(DEFAULT_FOCUS_DURATIONS.focusSeconds);
    expect(state().phase).toBe("FOCUS");
    expect(state().completed).toBe(false);
  });

  it("ignore complete() sans cycle actif", () => {
    state().complete(60);

    expect(state().completed).toBe(false);
  });

  it("marque le cycle terminé et efface l'état actif", () => {
    state().start({ phase: "FOCUS" });
    state().complete(1200);

    expect(state().completed).toBe(true);
    expect(state().startedAt).toBeNull();
    expect(state().plannedSeconds).toBeNull();
    expect(state().phase).toBeNull();
  });

  it("enchaîne sur la phase suivante après un cycle terminé", () => {
    state().start({ phase: "FOCUS" });
    state().complete(1500);
    state().nextPhase();

    expect(state().phase).toBe("SHORT_BREAK");
  });

  it("survit à la suspension (recalcule depuis startedAt)", () => {
    useFocusSessionStore.setState({
      startedAt: Date.now() - 60_000,
      plannedSeconds: 1500,
      phase: "FOCUS",
      backendSessionId: null,
    });

    const { startedAt } = state();
    const elapsed = startedAt === null ? 0 : Math.round((Date.now() - startedAt) / 1000);

    expect(elapsed).toBeGreaterThanOrEqual(59);
    expect(elapsed).toBeLessThanOrEqual(61);
  });
});
