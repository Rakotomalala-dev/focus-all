import { describe, expect, it, beforeEach } from "vitest";
import { useFocusSessionStore } from "./focus-session.store";

describe("useFocusSessionStore (RF-40)", () => {
  beforeEach(() => {
    useFocusSessionStore.getState().reset();
  });

  it("démarre une session avec startedAt + plannedSeconds + phase", () => {
    const store = useFocusSessionStore.getState();
    store.start({ plannedSeconds: 1500, phase: "FOCUS" });

    const state = useFocusSessionStore.getState();
    expect(state.startedAt).not.toBeNull();
    expect(state.plannedSeconds).toBe(1500);
    expect(state.phase).toBe("FOCUS");
    expect(state.completed).toBe(false);
  });

  it("calcule le temps écoulé depuis startedAt", () => {
    const store = useFocusSessionStore.getState();
    store.start({ plannedSeconds: 1500, phase: "FOCUS" });

    const elapsedSeconds = useFocusSessionStore.getState().elapsedSeconds();
    // Elapsed should be very small (just started)
    expect(elapsedSeconds).toBeGreaterThanOrEqual(0);
    expect(elapsedSeconds).toBeLessThan(5);
  });

  it("marque la session comme complétée et réinitialise l'état", () => {
    const store = useFocusSessionStore.getState();
    store.start({ plannedSeconds: 1500, phase: "FOCUS" });

    useFocusSessionStore.getState().complete(1200);

    const state = useFocusSessionStore.getState();
    expect(state.completed).toBe(true);
    expect(state.startedAt).toBeNull();
    expect(state.plannedSeconds).toBeNull();
    expect(state.phase).toBeNull();
  });

  it("passe à la phase suivante (FOCUS → SHORT_BREAK)", () => {
    const store = useFocusSessionStore.getState();
    store.start({ plannedSeconds: 1500, phase: "FOCUS" });

    useFocusSessionStore.getState().nextPhase();

    const state = useFocusSessionStore.getState();
    expect(state.phase).toBe("SHORT_BREAK");
  });

  it("réinitialise complètement la session", () => {
    const store = useFocusSessionStore.getState();
    store.start({ plannedSeconds: 1500, phase: "FOCUS" });

    useFocusSessionStore.getState().reset();

    const state = useFocusSessionStore.getState();
    expect(state.startedAt).toBeNull();
    expect(state.plannedSeconds).toBeNull();
    expect(state.phase).toBeNull();
    expect(state.completed).toBe(false);
  });

  it("survit à la suspension (recalcule depuis startedAt)", () => {
    const fakeStart = Date.now() - 60_000; // 1 min ago
    // Simulate a persisted state
    useFocusSessionStore.setState({
      startedAt: fakeStart,
      plannedSeconds: 1500,
      phase: "FOCUS",
      completed: false,
    });

    const state = useFocusSessionStore.getState();
    const elapsed = state.elapsedSeconds();
    // Should be ~60 seconds (within 5s tolerance)
    expect(elapsed).toBeGreaterThanOrEqual(55);
    expect(elapsed).toBeLessThanOrEqual(65);
  });
});
