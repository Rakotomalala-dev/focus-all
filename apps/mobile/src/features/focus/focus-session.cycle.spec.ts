import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_FOCUS_DURATIONS } from "./focus-timer";
import { useFocusSessionStore } from "./focus-session.store";

const TASK_ID = "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e55";

function state() {
  return useFocusSessionStore.getState();
}

describe("useFocusSessionStore — cycles (RF-40)", () => {
  beforeEach(() => {
    state().reset();
    state().setDurations(DEFAULT_FOCUS_DURATIONS);
  });

  it("lie le cycle à la tâche choisie et la conserve sur la phase suivante", () => {
    state().start({ phase: "FOCUS", taskId: TASK_ID });
    expect(state().taskId).toBe(TASK_ID);

    state().complete(1500);
    state().nextPhase();

    expect(state().taskId).toBe(TASK_ID);
    expect(state().phase).toBe("SHORT_BREAK");
    expect(state().plannedSeconds).toBe(DEFAULT_FOCUS_DURATIONS.shortBreakSeconds);
  });

  it("compte les cycles terminés et déclenche la pause longue après le 4e", () => {
    state().setDurations({ focusSeconds: 60, shortBreakSeconds: 30, longBreakSeconds: 120 });

    for (let cycle = 0; cycle < 4; cycle += 1) {
      state().start({ phase: "FOCUS", taskId: TASK_ID });
      state().complete(60);
    }

    expect(state().focusCyclesCompleted).toBe(4);
    state().nextPhase();
    expect(state().phase).toBe("LONG_BREAK");
    expect(state().plannedSeconds).toBe(120);
  });

  it("n'incrémente pas le compteur quand une pause se termine", () => {
    state().start({ phase: "SHORT_BREAK" });
    state().complete(300);

    expect(state().focusCyclesCompleted).toBe(0);
    expect(state().completed).toBe(true);
    expect(state().lastCompletedPhase).toBe("SHORT_BREAK");
  });

  it("interrompt un cycle actif sans le compter comme terminé", () => {
    state().start({ phase: "FOCUS", taskId: TASK_ID });
    state().abandon();

    expect(state().startedAt).toBeNull();
    expect(state().plannedSeconds).toBeNull();
    expect(state().phase).toBeNull();
    expect(state().completed).toBe(false);
    expect(state().focusCyclesCompleted).toBe(0);
  });

  it("clôture le cycle ouvert lors d'une réinitialisation", () => {
    state().start({ phase: "FOCUS", taskId: TASK_ID });
    const before = state().startedAt;
    state().reset();

    expect(before).not.toBeNull();
    expect(state().startedAt).toBeNull();
    expect(state().taskId).toBeNull();
    expect(state().focusCyclesCompleted).toBe(0);
  });

  it("applique les durées configurées au démarrage suivant", () => {
    state().setDurations({ focusSeconds: 30 * 60 });
    state().start({ phase: "FOCUS", taskId: TASK_ID });

    expect(state().plannedSeconds).toBe(1800);
  });

  it("clôture un cycle expiré même sans écran monté", () => {
    state().start({ phase: "FOCUS", taskId: TASK_ID });
    useFocusSessionStore.setState({ startedAt: Date.now() - DEFAULT_FOCUS_DURATIONS.focusSeconds * 1000 - 1_000 });

    state().settleExpiredCycle();

    expect(state().completed).toBe(true);
    expect(state().startedAt).toBeNull();
    expect(state().focusCyclesCompleted).toBe(1);
    expect(state().lastCompletedPhase).toBe("FOCUS");
  });

  it("ne touche pas un cycle en cours et ne compte qu'une fois", () => {
    state().start({ phase: "FOCUS" });
    state().settleExpiredCycle();

    expect(state().startedAt).not.toBeNull();
    expect(state().focusCyclesCompleted).toBe(0);

    useFocusSessionStore.setState({ startedAt: Date.now() - DEFAULT_FOCUS_DURATIONS.focusSeconds * 1000 });
    state().settleExpiredCycle();
    state().settleExpiredCycle();

    expect(state().focusCyclesCompleted).toBe(1);
  });

  it("borne les durées hors plage", () => {
    state().setDurations({ focusSeconds: 5, longBreakSeconds: 999_999 });

    expect(state().durations.focusSeconds).toBe(60);
    expect(state().durations.longBreakSeconds).toBe(240 * 60);
  });
});
