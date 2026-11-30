import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useSessionStore } from "../../../data/auth/session-store";
import { useConnectionStore } from "../../../data/offline/connection-store";
import {
  offlineService,
  replayOfflineOutbox,
  resetOfflineState,
  synchronizeOfflineState,
} from "../../../data/offline/offline-service-instance";
import {
  resolveTaskConflict,
  type ConflictResolution,
} from "../../../data/offline/conflict-resolution";
import { offlineStore } from "../../../data/offline/offline-store-instance";
import { syncClient } from "../../../data/offline/sync-client";
import {
  SYNC_POLL_INTERVAL_MS,
  pullRemoteChanges,
} from "../../../data/offline/sync-watcher";

export const OFFLINE_STATUS_KEY = ["offline", "status"] as const;
export const OFFLINE_CONFLICTS_KEY = ["offline", "conflicts"] as const;

export function useOfflineCache() {
  return useQuery({
    queryKey: OFFLINE_STATUS_KEY,
    queryFn: () => offlineService.readStatus(),
    staleTime: 5_000,
  });
}

// Bootstrap du miroir : à l'ouverture de session et à chaque retour en ligne,
// un instantané complet remplace la copie locale (RF-61). L'état de la
// synchronisation est publié dans le store consommé par le bandeau.
export function useOfflineSync(): void {
  const sessionStatus = useSessionStore((state) => state.status);
  const isOnline = useConnectionStore((state) => state.isOnline);
  const queryClient = useQueryClient();

  // Au démarrage, le bandeau doit afficher la date du miroir persistant avant
  // même que le premier appel réseau n'aboutisse.
  useEffect(() => {
    let active = true;
    void offlineService.readStatus().then(
      (status) => {
        if (active && status.lastSyncAt !== null) {
          useConnectionStore.getState().setLastSyncAt(status.lastSyncAt);
        }
      },
      // La lecture est exposée par `useOfflineCache` ; un échec ici ne doit pas
      // empêcher le bootstrap, la synchronisation qui suit retentera.
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (sessionStatus !== "signedIn" || !isOnline) return;

    // RF-62 : l'outbox passe avant l'instantané complet, sinon les créations
    // et modifications locales seraient écrasées par la copie serveur.
    void (async () => {
      const replay = await replayOfflineOutbox();
      if (replay.remaining > 0) return;

      const outcome = await synchronizeOfflineState();
      if (outcome.ok) {
        await queryClient.invalidateQueries({ queryKey: OFFLINE_STATUS_KEY });
      }
    })();
  }, [isOnline, queryClient, sessionStatus]);

  // RF-60 : sans action manuelle, un second appareil reçoit les mutations
  // confirmées via un pull incrémental toutes les 2 s (p95 < 5 s).
  useEffect(() => {
    if (sessionStatus !== "signedIn" || !isOnline) return;

    let active = true;
    let inFlight = false;

    const tick = async (): Promise<void> => {
      if (inFlight) return;
      inFlight = true;
      try {
        // Tant que l'outbox n'est pas vidée, un pull écraserait les mutations
        // locales. On tente le rejeu et on repousse le pull au tick suivant.
        const status = await offlineStore.readStatus();
        if (status.outboxCount > 0) {
          const replay = await replayOfflineOutbox();
          if (replay.applied + replay.conflicts > 0) {
            await queryClient.invalidateQueries({ queryKey: ["tasks"] });
          }
          return;
        }

        const outcome = await pullRemoteChanges({
          store: offlineStore,
          sync: syncClient,
          now: () => new Date(),
        });
        if (!active) return;
        if (outcome.changed) {
          useConnectionStore.getState().setLastSyncAt(outcome.syncedAt);
          useConnectionStore.getState().setSyncLatencyMs(outcome.latencyMs);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["tasks"] }),
            queryClient.invalidateQueries({ queryKey: ["projects"] }),
            queryClient.invalidateQueries({ queryKey: ["tags"] }),
            queryClient.invalidateQueries({ queryKey: ["views"] }),
            queryClient.invalidateQueries({ queryKey: OFFLINE_STATUS_KEY }),
          ]);
        }
        useConnectionStore.getState().setSyncStatus("idle");
      } catch {
        if (active) {
          useConnectionStore.getState().setSyncStatus("error");
        }
      } finally {
        inFlight = false;
      }
    };

    void tick();
    const timer = setInterval(() => {
      void tick();
    }, SYNC_POLL_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isOnline, queryClient, sessionStatus]);
}

// RF-63 : les conflits sont relus du stockage persistant, jamais d'un état en
// mémoire : un redémarrage de l'application ne fait pas perdre le choix.
export function useOfflineConflicts() {
  return useQuery({
    queryKey: OFFLINE_CONFLICTS_KEY,
    queryFn: () => offlineStore.readConflicts(),
    staleTime: 5_000,
  });
}

export function useResolveConflict() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      readonly id: string;
      readonly resolution: ConflictResolution;
    }) => resolveTaskConflict(offlineStore, input.id, input.resolution),
    onSuccess: async (result) => {
      // Un choix local crée une mutation : on la pousse tout de suite pour que
      // l'écran ne reste pas sur un état « en attente » sans raison.
      if (result.pending !== null) {
        await replayOfflineOutbox();
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: OFFLINE_CONFLICTS_KEY }),
        queryClient.invalidateQueries({ queryKey: OFFLINE_STATUS_KEY }),
      ]);
    },
  });
}

// RF-64 : la réinitialisation vide la copie locale puis recharge un instantané
// complet ; l'échec est remonté à l'écran, jamais avalé.
export function useResetOfflineData() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const outcome = await resetOfflineState();
      if (!outcome.ok) throw outcome.error;
      return outcome.result;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["tags"] }),
        queryClient.invalidateQueries({ queryKey: OFFLINE_STATUS_KEY }),
      ]);
    },
  });
}
