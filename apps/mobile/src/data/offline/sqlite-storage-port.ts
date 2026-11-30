import * as SQLite from "expo-sqlite";
import type { OfflineStoragePort, StoredConflict, StoredOutboxEntry } from "./storage-port";

// Miroir SQLite natif (Android M1) + outbox d'écriture hors ligne (RF-62). Les
// entités restent stockées en payload JSON ; l'outbox a sa propre table pour
// survivre à une réinitialisation du miroir (RF-64) et conserver son ordre
// d'insertion via `seq`.
const DATABASE_NAME = "focus-offline.db";

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS offline_entities (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (collection, id)
);
CREATE TABLE IF NOT EXISTS offline_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT
);
CREATE TABLE IF NOT EXISTS offline_outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  base_version INTEGER,
  payload TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS offline_outbox_entity ON offline_outbox (entity_id, seq);
CREATE TABLE IF NOT EXISTS offline_conflicts (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  local_payload TEXT,
  server_payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`;

type EntityRow = { readonly id: string; readonly payload: string };
type MetaRow = { readonly value: string | null };
type OutboxRow = {
  readonly id: string;
  readonly entity_type: string;
  readonly entity_id: string;
  readonly operation: StoredOutboxEntry["operation"];
  readonly base_version: number | null;
  readonly payload: string | null;
  readonly created_at: string;
};
type ConflictRow = {
  readonly id: string;
  readonly task_id: string;
  readonly operation: StoredConflict["operation"];
  readonly local_payload: string | null;
  readonly server_payload: string;
  readonly created_at: string;
};

export function createSqliteStoragePort(
  databaseName: string = DATABASE_NAME,
): OfflineStoragePort {
  let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

  function database(): Promise<SQLite.SQLiteDatabase> {
    databasePromise ??= SQLite.openDatabaseAsync(databaseName).then(async (opened) => {
      await opened.execAsync(SCHEMA);
      return opened;
    });
    return databasePromise;
  }

  return {
    initialize: async () => {
      await database();
    },

    readCollection: async (collection) => {
      const opened = await database();
      return opened.getAllAsync<EntityRow>(
        "SELECT id, payload FROM offline_entities WHERE collection = ? ORDER BY id",
        collection,
      );
    },

    replaceCollection: async (collection, entities) => {
      const opened = await database();
      await opened.withTransactionAsync(async () => {
        await opened.runAsync(
          "DELETE FROM offline_entities WHERE collection = ?",
          collection,
        );
        for (const entity of entities) {
          await opened.runAsync(
            "INSERT INTO offline_entities (collection, id, payload) VALUES (?, ?, ?)",
            collection,
            entity.id,
            entity.payload,
          );
        }
      });
    },

    upsertEntities: async (collection, entities) => {
      const opened = await database();
      await opened.withTransactionAsync(async () => {
        for (const entity of entities) {
          await opened.runAsync(
            `INSERT INTO offline_entities (collection, id, payload) VALUES (?, ?, ?)
             ON CONFLICT(collection, id) DO UPDATE SET payload = excluded.payload`,
            collection,
            entity.id,
            entity.payload,
          );
        }
      });
    },

    deleteEntities: async (collection, ids) => {
      const opened = await database();
      await opened.withTransactionAsync(async () => {
        for (const id of ids) {
          await opened.runAsync(
            "DELETE FROM offline_entities WHERE collection = ? AND id = ?",
            collection,
            id,
          );
        }
      });
    },

    readMeta: async (key) => {
      const opened = await database();
      const row = await opened.getFirstAsync<MetaRow>(
        "SELECT value FROM offline_meta WHERE key = ?",
        key,
      );
      return row?.value ?? null;
    },

    writeMeta: async (key, value) => {
      const opened = await database();
      await opened.runAsync(
        `INSERT INTO offline_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        key,
        value,
      );
    },

    readOutbox: async () => {
      const opened = await database();
      const rows = await opened.getAllAsync<OutboxRow>(
        `SELECT id, entity_type, entity_id, operation, base_version, payload, created_at
         FROM offline_outbox ORDER BY seq ASC`,
      );
      return rows.map((row) => ({
        id: row.id,
        entityType: row.entity_type,
        entityId: row.entity_id,
        operation: row.operation,
        baseVersion: row.base_version,
        payload: row.payload,
        createdAt: row.created_at,
      }));
    },

    putOutbox: async (entry) => {
      const opened = await database();
      await opened.runAsync(
        `INSERT INTO offline_outbox
           (id, entity_type, entity_id, operation, base_version, payload, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           entity_type = excluded.entity_type,
           entity_id = excluded.entity_id,
           operation = excluded.operation,
           base_version = excluded.base_version,
           payload = excluded.payload,
           created_at = excluded.created_at`,
        entry.id,
        entry.entityType,
        entry.entityId,
        entry.operation,
        entry.baseVersion,
        entry.payload,
        entry.createdAt,
      );
    },

    deleteOutbox: async (ids) => {
      const opened = await database();
      await opened.withTransactionAsync(async () => {
        for (const id of ids) {
          await opened.runAsync("DELETE FROM offline_outbox WHERE id = ?", id);
        }
      });
    },

    readConflicts: async () => {
      const opened = await database();
      const rows = await opened.getAllAsync<ConflictRow>(
        `SELECT id, task_id, operation, local_payload, server_payload, created_at
         FROM offline_conflicts ORDER BY created_at ASC`,
      );
      return rows.map((row) => ({
        id: row.id,
        taskId: row.task_id,
        operation: row.operation,
        localPayload: row.local_payload,
        serverPayload: row.server_payload,
        createdAt: row.created_at,
      }));
    },

    putConflict: async (conflict) => {
      const opened = await database();
      await opened.runAsync(
        `INSERT INTO offline_conflicts
           (id, task_id, operation, local_payload, server_payload, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           task_id = excluded.task_id,
           operation = excluded.operation,
           local_payload = excluded.local_payload,
           server_payload = excluded.server_payload,
           created_at = excluded.created_at`,
        conflict.id,
        conflict.taskId,
        conflict.operation,
        conflict.localPayload,
        conflict.serverPayload,
        conflict.createdAt,
      );
    },

    deleteConflict: async (id) => {
      const opened = await database();
      await opened.runAsync("DELETE FROM offline_conflicts WHERE id = ?", id);
    },

    clear: async () => {
      const opened = await database();
      await opened.withTransactionAsync(async () => {
        await opened.runAsync("DELETE FROM offline_entities");
        await opened.runAsync("DELETE FROM offline_meta WHERE key <> 'deviceId'");
        // L'outbox est volontairement conservée (RF-64).
      });
    },
  };
}
