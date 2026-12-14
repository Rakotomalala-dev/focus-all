import { useEffect } from "react";
import { API_BASE_URL, refreshAccessToken } from "../auth/auth-instance";
import { useSessionStore } from "../auth/session-store";
import { queryClient } from "../query-client";
import { invalidatedKeys, startRealtime } from "./realtime";

// Le canal suit la session : chaque jeton (y compris après un refresh) ouvre un
// socket neuf, la déconnexion le ferme.
export function useRealtime(): void {
  const tokens = useSessionStore((state) => state.tokens);

  useEffect(() => {
    if (tokens === null) {
      return;
    }

    const handle = startRealtime({
      baseUrl: API_BASE_URL,
      getToken: () => useSessionStore.getState().tokens?.accessToken ?? null,
      // Jeton expiré : on rafraîchit, puis le changement de session relance le
      // canal avec le nouveau jeton.
      refreshToken: refreshAccessToken,
      onEvent: (event) => {
        for (const queryKey of invalidatedKeys(event.type)) {
          void queryClient.invalidateQueries({ queryKey });
        }
      },
    });

    return handle.stop;
  }, [tokens]);
}
