// Port de persistance du miroir hors ligne et de l'outbox (RF-61/RF-62/RF-64).
// Le domaine ne connaît ni SQLite ni `localStorage` : l'app native utilise
// `expo-sqlite`, le Web un stockage clé/valeur, les tests une Map.
export const OFFLINE_COLLECTIONS = ["tasks", "projects", "tags"] as const;
export type OfflineCollection = (typeof OFFLINE_COLLECTIONS)[number];

export const OFFLINE_META_KEYS = ["cursor", "lastSyncAt", "deviceId"] as const;
export type OfflineMetaKey = (typeof OFFLINE_META_KEYS)[number];

export type StoredEntity = {
  readonly id: string;
  readonly payload: string;
};

export const OUTBOX_OPERATIONS = ["CREATE", "UPDATE", "DELETE"] as const;
export type OutboxOperation = (typeof OUTBOX_OPERATIONS)[number];

// Une entrée reste volontairement opaque pour le port : le payload est du JSON
// sérialisé par le domaine, ce qui évite de coupler le stockage aux schémas
// Zod des tâches.
export type StoredOutboxEntry = {
  /** `clientMutationId` : clé d'idempotence du push serveur. */
  readonly id: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly operation: OutboxOperation;
  readonly baseVersion: number | null;
  readonly payload: string | null;
  readonly createdAt: string;
};

// RF-63 : conflit conservé pour comparaison explicite. Les deux versions sont
// stockées en JSON complet pour que l'utilisateur puisse choisir sans réseau.
export type StoredConflict = {
  readonly id: string;
  readonly taskId: string;
  readonly operation: OutboxOperation;
  readonly localPayload: string | null;
  readonly serverPayload: string;
  readonly createdAt: string;
};

export type OfflineStoragePort = {
  /** Ouvre la base et crée le schéma — idempotent, appelé à chaque démarrage. */
  readonly initialize: () => Promise<void>;
  readonly readCollection: (collection: OfflineCollection) => Promise<readonly StoredEntity[]>;
  /** Remplace toute la collection (instantané complet). */
  readonly replaceCollection: (
    collection: OfflineCollection,
    entities: readonly StoredEntity[],
  ) => Promise<void>;
  readonly upsertEntities: (
    collection: OfflineCollection,
    entities: readonly StoredEntity[],
  ) => Promise<void>;
  readonly deleteEntities: (
    collection: OfflineCollection,
    ids: readonly string[],
  ) => Promise<void>;
  readonly readMeta: (key: OfflineMetaKey) => Promise<string | null>;
  readonly writeMeta: (key: OfflineMetaKey, value: string | null) => Promise<void>;
  /** Outbox RF-62, dans l'ordre d'insertion (créations avant mises à jour). */
  readonly readOutbox: () => Promise<readonly StoredOutboxEntry[]>;
  /** Insère ou remplace une entrée par `id` sans changer son ordre. */
  readonly putOutbox: (entry: StoredOutboxEntry) => Promise<void>;
  readonly deleteOutbox: (ids: readonly string[]) => Promise<void>;
  readonly readConflicts: () => Promise<readonly StoredConflict[]>;
  readonly putConflict: (conflict: StoredConflict) => Promise<void>;
  readonly deleteConflict: (id: string) => Promise<void>;
  /**
   * Vide le miroir et les métadonnées de synchronisation. `deviceId` est
   * conservé et l'outbox RF-62 n'est jamais vidée (RF-64).
   */
  readonly clear: () => Promise<void>;
};

export function createMemoryStoragePort(): OfflineStoragePort {
  const collections = new Map<OfflineCollection, Map<string, string>>();
  const meta = new Map<OfflineMetaKey, string>();
  // `Map` conserve l'ordre d'insertion : le rejeu voit CREATE avant UPDATE.
  const outbox = new Map<string, StoredOutboxEntry>();
  const conflicts = new Map<string, StoredConflict>();

  function collection(name: OfflineCollection): Map<string, string> {
    const existing = collections.get(name);
    if (existing !== undefined) return existing;
    const created = new Map<string, string>();
    collections.set(name, created);
    return created;
  }

  return {
    initialize: async () => undefined,

    readCollection: async (name) =>
      [...collection(name).entries()].map(([id, payload]) => ({ id, payload })),

    replaceCollection: async (name, entities) => {
      collections.set(name, new Map(entities.map((entity) => [entity.id, entity.payload])));
    },

    upsertEntities: async (name, entities) => {
      const target = collection(name);
      for (const entity of entities) {
        target.set(entity.id, entity.payload);
      }
    },

    deleteEntities: async (name, ids) => {
      const target = collection(name);
      for (const id of ids) {
        target.delete(id);
      }
    },

    readMeta: async (key) => meta.get(key) ?? null,

    writeMeta: async (key, value) => {
      if (value === null) {
        meta.delete(key);
        return;
      }
      meta.set(key, value);
    },

    readOutbox: async () => [...outbox.values()],

    putOutbox: async (entry) => {
      outbox.set(entry.id, entry);
    },

    deleteOutbox: async (ids) => {
      for (const id of ids) {
        outbox.delete(id);
      }
    },

    readConflicts: async () => [...conflicts.values()],

    putConflict: async (conflict) => {
      conflicts.set(conflict.id, conflict);
    },

    deleteConflict: async (id) => {
      conflicts.delete(id);
    },

    clear: async () => {
      collections.clear();
      meta.delete("cursor");
      meta.delete("lastSyncAt");
    },
  };
}
