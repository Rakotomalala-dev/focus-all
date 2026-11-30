import type { OfflineStore } from "./offline-store";
import type { SyncClient } from "./sync-client";

// RF-60 : rapatrie les changements confirmés depuis le dernier curseur. Le
// polling est volontairement borné (pages de 500) pour ne jamais bloquer
// l'interface sur un journal très en retard ; un instantané complet reste le
// filet de sécurité en cas de corruption.
export const SYNC_POLL_INTERVAL_MS = 2_000;
const MAX_PAGES = 20;

export type PullOutcome = {
  readonly applied: number;
  readonly cursor: number;
  readonly changed: boolean;
  readonly syncedAt: string;
  /**
   * RF-60 : délai entre la dernière écriture serveur reçue et sa réception
   * locale. `null` quand le pull n'apporte aucun changement. Une horloge locale
   * en avance peut donner une valeur négative : elle est ramenée à 0.
   */
  readonly latencyMs: number | null;
};

export type SyncWatcherDeps = {
  readonly store: OfflineStore;
  readonly sync: Pick<SyncClient, "pull">;
  readonly now: () => Date;
};

export async function pullRemoteChanges(deps: SyncWatcherDeps): Promise<PullOutcome> {
  await deps.store.initialize();
  const status = await deps.store.readStatus();
  const syncedAt = deps.now().toISOString();

  let cursor = status.cursor;
  let applied = 0;
  let changed = false;
  let latestChangedAt: number | null = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await deps.sync.pull(cursor);
    if (result.changes.length > 0) {
      applied += await deps.store.applySyncChanges(result.changes, syncedAt);
      changed = true;
      for (const change of result.changes) {
        const changedAt = Date.parse(change.changedAt);
        if (!Number.isNaN(changedAt)) {
          latestChangedAt = Math.max(latestChangedAt ?? changedAt, changedAt);
        }
      }
    }
    cursor = result.nextCursor;
    if (!result.hasMore) {
      break;
    }
  }

  const receivedAt = deps.now().getTime();
  const latencyMs =
    latestChangedAt === null ? null : Math.max(0, receivedAt - latestChangedAt);

  return { applied, cursor, changed, syncedAt, latencyMs };
}
