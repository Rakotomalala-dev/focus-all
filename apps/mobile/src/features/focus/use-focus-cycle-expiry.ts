import { useEffect } from "react";
import { AppState } from "react-native";
import { useFocusSessionStore } from "./focus-session.store";

// RF-40 — la fin de cycle est enregistrée même quand l'écran Pomodoro n'est pas
// monté : le hook vit à la racine de l'application. L'échéance reste calculée
// depuis l'horodatage persisté ; le minuteur ne fait que déclencher la
// vérification, il ne décompte jamais le temps.
export function useFocusCycleExpiry(): void {
  const startedAt = useFocusSessionStore((state) => state.startedAt);
  const plannedSeconds = useFocusSessionStore((state) => state.plannedSeconds);
  const settleExpiredCycle = useFocusSessionStore((state) => state.settleExpiredCycle);

  useEffect(() => {
    if (startedAt === null || plannedSeconds === null) {
      return;
    }

    const deadline = startedAt + plannedSeconds * 1000;
    const timeout = setTimeout(settleExpiredCycle, Math.max(0, deadline - Date.now()) + 250);

    // Les minuteurs JS sont suspendus en arrière-plan : au retour au premier
    // plan, on revérifie l'horodatage avant de réarmer.
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") {
        settleExpiredCycle();
      }
    });

    return () => {
      clearTimeout(timeout);
      subscription.remove();
    };
  }, [startedAt, plannedSeconds, settleExpiredCycle]);
}
