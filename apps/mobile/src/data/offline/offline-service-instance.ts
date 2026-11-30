import { remoteProjectRepository } from "../projects/project-repository-instance";
import { remoteTagRepository } from "../tags/tag-repository-instance";
import { useConnectionStore } from "./connection-store";
import { createOfflineService, type OfflineSyncOutcome } from "./offline-service";
import { offlineStore } from "./offline-store-instance";
import { replayOutbox, type OutboxReplayOutcome } from "./outbox-replay";
import { syncClient } from "./sync-client";

export const offlineService = createOfflineService({
  store: offlineStore,
  sync: syncClient,
  projects: remoteProjectRepository,
  tags: remoteTagRepository,
  now: () => new Date(),
});

// Le bandeau et les réglages lisent l'état via le store : ces deux fonctions
// sont le seul endroit qui traduit un résultat de synchronisation en état UI.
function publish(outcome: OfflineSyncOutcome): OfflineSyncOutcome {
  const { setLastSyncAt, setSyncStatus } = useConnectionStore.getState();
  if (outcome.ok) {
    setLastSyncAt(outcome.result.syncedAt);
    setSyncStatus("idle");
  } else {
    setSyncStatus("error");
  }
  return outcome;
}

export async function synchronizeOfflineState(): Promise<OfflineSyncOutcome> {
  useConnectionStore.getState().setSyncStatus("syncing");
  return publish(await offlineService.synchronize());
}

export async function resetOfflineState(): Promise<OfflineSyncOutcome> {
  useConnectionStore.getState().setSyncStatus("syncing");
  return publish(await offlineService.resetLocalData());
}

let replayInFlight: Promise<OutboxReplayOutcome> | null = null;

/**
 * RF-62 : rejoue l'outbox une seule fois à la fois (l'effet de reconnexion et
 * le polling peuvent tomber au même instant). L'état publié alimente le
 * bandeau : `error` signifie que les mutations restent en attente.
 */
export function replayOfflineOutbox(): Promise<OutboxReplayOutcome> {
  if (replayInFlight !== null) return replayInFlight;

  useConnectionStore.getState().setSyncStatus("syncing");
  replayInFlight = replayOutbox({
    store: offlineStore,
    sync: syncClient,
    resync: async () => {
      const result = await offlineService.synchronize();
      if (!result.ok) throw result.error;
      useConnectionStore.getState().setLastSyncAt(result.result.syncedAt);
    },
  })
    .then((outcome) => {
      // Un rejet déterministe n'est pas une coupure, mais l'utilisateur doit
      // voir que des mutations n'ont pas été appliquées.
      useConnectionStore
        .getState()
        .setSyncStatus(outcome.error === null && outcome.rejected === 0 ? "idle" : "error");
      return outcome;
    })
    .finally(() => {
      replayInFlight = null;
    });
  return replayInFlight;
}
