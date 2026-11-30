import type { SyncMutation, SyncPushResult } from "@focus/contracts";
import type { OfflineStore, PendingTaskMutation } from "./offline-store";
import type { SyncClient } from "./sync-client";

// RF-62 : rejeu de l'outbox à la reconnexion. Le serveur applique déjà chaque
// mutation dans sa propre transaction et déduplique par `clientMutationId` ; le
// client envoie donc une mutation à la fois pour pouvoir aligner la
// `baseVersion` des mutations suivantes d'une même tâche (CREATE puis UPDATE).
export type OutboxReplayOutcome = {
  readonly attempted: number;
  readonly applied: number;
  readonly conflicts: number;
  readonly rejected: number;
  readonly remaining: number;
  /** Renseigné sur coupure réseau : les entrées restent dans l'outbox. */
  readonly error: unknown | null;
};

export type OutboxReplayDeps = {
  readonly store: OfflineStore;
  readonly sync: Pick<SyncClient, "push">;
  /**
   * RF-62 : après un rejet définitif, la mutation optimiste n'existe pas côté
   * serveur. Un instantané complet retire la tâche fantôme du miroir.
   */
  readonly resync?: () => Promise<void>;
};

type MutableEntry = {
  -readonly [Key in keyof PendingTaskMutation]: PendingTaskMutation[Key];
};

function buildMutation(entry: PendingTaskMutation): SyncMutation | null {
  const base = {
    clientMutationId: entry.id,
    entityType: "task" as const,
    entityId: entry.entityId,
    operation: entry.operation,
  };

  if (entry.operation === "CREATE") {
    return entry.payload === null ? null : { ...base, payload: entry.payload };
  }

  // Le serveur refuse une mise à jour ou une suppression sans version de base.
  if (entry.baseVersion === null) return null;

  if (entry.operation === "DELETE") {
    return { ...base, baseVersion: entry.baseVersion };
  }

  return entry.payload === null
    ? null
    : { ...base, baseVersion: entry.baseVersion, payload: entry.payload };
}

function resultFor(
  entry: PendingTaskMutation,
  results: readonly SyncPushResult[],
): SyncPushResult | undefined {
  return (
    results.find((result) => result.clientMutationId === entry.id) ?? results[0]
  );
}

export async function replayOutbox(deps: OutboxReplayDeps): Promise<OutboxReplayOutcome> {
  await deps.store.initialize();
  const stored = await deps.store.readOutbox();
  const entries: MutableEntry[] = stored.map((entry) => ({ ...entry }));

  let applied = 0;
  let conflicts = 0;
  let rejected = 0;

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (entry === undefined) continue;

    const mutation = buildMutation(entry);
    if (mutation === null) {
      // Entrée incomplète (payload ou version manquants) : la rejouer ne peut
      // pas réussir, on la retire pour ne pas bloquer les suivantes.
      await deps.store.removeOutbox([entry.id]);
      rejected += 1;
      continue;
    }

    let response;
    try {
      response = await deps.sync.push([mutation]);
    } catch (error) {
      return {
        attempted: entries.length,
        applied,
        conflicts,
        rejected,
        remaining: (await deps.store.readOutbox()).length,
        error,
      };
    }

    const result = resultFor(entry, response.results);
    if (result === undefined) {
      await deps.store.removeOutbox([entry.id]);
      rejected += 1;
      continue;
    }

    if (result.status === "rejected") {
      // Rejet déterministe (payload invalide, tâche absente) : réessayer ne
      // changerait rien. Le compteur permet à l'appelant de le signaler.
      await deps.store.removeOutbox([entry.id]);
      rejected += 1;
      continue;
    }

    if (result.status === "conflict") {
      // RF-63 : la version locale est conservée à part, puis la version serveur
      // devient la référence visible. L'utilisateur choisit ensuite serveur,
      // local ou fusion dans les réglages ; rien n'est écrasé silencieusement.
      const localTask = await deps.store.findTask(entry.entityId);
      if (result.server !== null && result.server !== undefined) {
        await deps.store.recordConflict({
          id: entry.id,
          taskId: entry.entityId,
          operation: entry.operation,
          localTask,
          serverTask: result.server,
        });
        await deps.store.saveTasks([result.server]);
      } else {
        await deps.store.removeTasks([entry.entityId]);
      }
      conflicts += 1;
    } else {
      if (result.server !== null && result.server !== undefined) {
        await deps.store.saveTasks([result.server]);
      } else {
        // DELETE appliqué : le serveur ne renvoie pas d'entité.
        await deps.store.removeTasks([entry.entityId]);
      }
      applied += 1;
    }

    await deps.store.removeOutbox([entry.id]);

    // Les mutations suivantes de la même tâche ont été construites sur la
    // version locale précédente : elles doivent partir de la version renvoyée
    // par le serveur (ou de celle du conflit).
    if (result.version !== undefined) {
      for (let next = index + 1; next < entries.length; next += 1) {
        const later = entries[next];
        if (
          later !== undefined &&
          later.entityId === entry.entityId &&
          later.baseVersion !== null
        ) {
          later.baseVersion = result.version;
          await deps.store.updateOutboxBaseVersion(later.id, result.version);
        }
      }
    }
  }

  const remaining = (await deps.store.readOutbox()).length;
  let resyncError: unknown = null;

  // Un rejet ne produit aucune ligne serveur : sans instantané, la ligne
  // optimiste resterait indéfiniment dans le miroir. On resynchronise seulement
  // si la file est vide, pour ne pas écraser d'autres mutations en attente.
  if (rejected > 0 && remaining === 0 && deps.resync !== undefined) {
    try {
      await deps.resync();
    } catch (error) {
      resyncError = error;
    }
  }

  return {
    attempted: entries.length,
    applied,
    conflicts,
    rejected,
    remaining,
    error: resyncError,
  };
}
