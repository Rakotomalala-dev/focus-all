import {
  createMemoryStoragePort,
  OFFLINE_COLLECTIONS,
  type OfflineMetaKey,
  type OfflineStoragePort,
  type StoredConflict,
  type StoredEntity,
  type StoredOutboxEntry,
} from "./storage-port";

// Le Web (export Expo) ne charge pas le module natif SQLite : le même miroir
// est persisté dans `localStorage`, avec une clé par collection et par
// métadonnée. Sans stockage navigateur (SSR, mode privé verrouillé), le port
// mémoire garde l'application fonctionnelle pour la session.
const PREFIX = "focus.offline";
const OUTBOX_KEY = `${PREFIX}.outbox`;
const CONFLICTS_KEY = `${PREFIX}.conflicts`;

function collectionKey(collection: string): string {
  return `${PREFIX}.entities.${collection}`;
}

function metaKey(key: OfflineMetaKey): string {
  return `${PREFIX}.meta.${key}`;
}

function isStoredConflict(value: unknown): value is StoredConflict {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<StoredConflict>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.taskId === "string" &&
    (candidate.operation === "CREATE" ||
      candidate.operation === "UPDATE" ||
      candidate.operation === "DELETE") &&
    (candidate.localPayload === null || typeof candidate.localPayload === "string") &&
    typeof candidate.serverPayload === "string" &&
    typeof candidate.createdAt === "string"
  );
}

function isStoredOutboxEntry(value: unknown): value is StoredOutboxEntry {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<StoredOutboxEntry>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.entityType === "string" &&
    typeof candidate.entityId === "string" &&
    (candidate.operation === "CREATE" ||
      candidate.operation === "UPDATE" ||
      candidate.operation === "DELETE") &&
    (candidate.baseVersion === null || typeof candidate.baseVersion === "number") &&
    (candidate.payload === null || typeof candidate.payload === "string") &&
    typeof candidate.createdAt === "string"
  );
}

export function createWebStoragePort(): OfflineStoragePort {
  if (typeof localStorage === "undefined") {
    return createMemoryStoragePort();
  }

  function isStoredEntity(value: unknown): value is StoredEntity {
    if (typeof value !== "object" || value === null) return false;
    if (!("id" in value) || !("payload" in value)) return false;
    return typeof value.id === "string" && typeof value.payload === "string";
  }

  function readEntities(key: string): readonly StoredEntity[] {
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isStoredEntity) : [];
    } catch {
      return [];
    }
  }

  function readOutbox(): readonly StoredOutboxEntry[] {
    const raw = localStorage.getItem(OUTBOX_KEY);
    if (raw === null) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isStoredOutboxEntry) : [];
    } catch {
      return [];
    }
  }

  function writeOutbox(entries: readonly StoredOutboxEntry[]): void {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(entries));
  }

  function readConflicts(): readonly StoredConflict[] {
    const raw = localStorage.getItem(CONFLICTS_KEY);
    if (raw === null) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isStoredConflict) : [];
    } catch {
      return [];
    }
  }

  function writeConflicts(entries: readonly StoredConflict[]): void {
    localStorage.setItem(CONFLICTS_KEY, JSON.stringify(entries));
  }

  function writeJson(key: string, value: unknown): void {
    localStorage.setItem(key, JSON.stringify(value));
  }

  return {
    initialize: async () => undefined,

    readCollection: async (collection) => readEntities(collectionKey(collection)),

    replaceCollection: async (collection, entities) => {
      writeJson(collectionKey(collection), entities);
    },

    upsertEntities: async (collection, entities) => {
      const current = readEntities(collectionKey(collection));
      const merged = new Map(current.map((entity) => [entity.id, entity.payload]));
      for (const entity of entities) {
        merged.set(entity.id, entity.payload);
      }
      writeJson(
        collectionKey(collection),
        [...merged.entries()].map(([id, payload]) => ({ id, payload })),
      );
    },

    deleteEntities: async (collection, ids) => {
      const removed = new Set(ids);
      const current = readEntities(collectionKey(collection));
      writeJson(
        collectionKey(collection),
        current.filter((entity) => !removed.has(entity.id)),
      );
    },

    readMeta: async (key) => {
      const value = localStorage.getItem(metaKey(key));
      return value === null ? null : value;
    },

    writeMeta: async (key, value) => {
      if (value === null) {
        localStorage.removeItem(metaKey(key));
        return;
      }
      localStorage.setItem(metaKey(key), value);
    },

    readOutbox: async () => readOutbox(),

    putOutbox: async (entry) => {
      const current = readOutbox();
      const existing = current.findIndex((item) => item.id === entry.id);
      if (existing >= 0) {
        const next = [...current];
        next[existing] = entry;
        writeOutbox(next);
        return;
      }
      writeOutbox([...current, entry]);
    },

    deleteOutbox: async (ids) => {
      const removed = new Set(ids);
      writeOutbox(readOutbox().filter((entry) => !removed.has(entry.id)));
    },

    readConflicts: async () => readConflicts(),

    putConflict: async (conflict) => {
      const current = readConflicts();
      const existing = current.findIndex((item) => item.id === conflict.id);
      if (existing >= 0) {
        const next = [...current];
        next[existing] = conflict;
        writeConflicts(next);
        return;
      }
      writeConflicts([...current, conflict]);
    },

    deleteConflict: async (id) => {
      writeConflicts(readConflicts().filter((conflict) => conflict.id !== id));
    },

    clear: async () => {
      for (const collection of OFFLINE_COLLECTIONS) {
        localStorage.removeItem(collectionKey(collection));
      }
      localStorage.removeItem(metaKey("cursor"));
      localStorage.removeItem(metaKey("lastSyncAt"));
      // L'outbox RF-62 survit à la réinitialisation du miroir (RF-64).
    },
  };
}
