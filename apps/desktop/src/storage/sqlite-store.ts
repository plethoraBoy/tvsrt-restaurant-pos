import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { SerializedOfflineOperation } from "../shared/contract";
import { createDefaultStoreData, LocalStore, type StoreData } from "./local-store";
import { reportStorageFailure } from "./storage-errors";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** SQLite-backed replacement for the JSON store, with legacy data migration. */
export class SqliteStore {
  private readonly db: Database;
  private data: StoreData;

  constructor(readonly filePath: string, private readonly legacyFilePath?: string) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new Database(filePath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cache (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sync_queue (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT UNIQUE,
        status TEXT NOT NULL,
        next_attempt_at TEXT,
        created_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
    `);
    this.data = this.load();
  }

  private load(): StoreData {
    const state = this.db.prepare("SELECT value FROM app_state WHERE key = 'app'").get() as
      | { value: string }
      | undefined;
    const cacheRows = this.db.prepare("SELECT key, value FROM cache").all() as Array<{
      key: string;
      value: string;
    }>;
    const queueRows = this.db.prepare("SELECT payload FROM sync_queue ORDER BY created_at ASC").all() as Array<{
      payload: string;
    }>;

    if (!state && cacheRows.length === 0 && queueRows.length === 0 && this.legacyFilePath) {
      try {
        const legacy = new LocalStore(this.legacyFilePath).getSnapshot();
        this.data = legacy;
        this.persist();
        return clone(this.data);
      } catch (error) {
        reportStorageFailure("local", this.legacyFilePath, error);
      }
    }

    const base = createDefaultStoreData();
    if (state) {
      try {
        const parsed = JSON.parse(state.value) as Partial<StoreData>;
        if (parsed.preferences) base.preferences = parsed.preferences;
        if (parsed.scanner) base.scanner = parsed.scanner;
      } catch (error) {
        reportStorageFailure("local", `${this.filePath}:state`, error);
      }
    }
    for (const row of cacheRows) {
      try {
        base.cache[row.key] = JSON.parse(row.value);
      } catch {
        // Corrupt cache rows are skipped; the API can repopulate them.
      }
    }
    for (const row of queueRows) {
      try {
        base.queue.push(JSON.parse(row.payload) as SerializedOfflineOperation);
      } catch {
        // Corrupt queue rows are skipped; valid sales remain intact.
      }
    }
    this.data = base;
    return clone(this.data);
  }

  getSnapshot(): StoreData {
    return clone(this.data);
  }

  update<T>(mutator: (data: StoreData) => T): T {
    const result = mutator(this.data);
    this.persist();
    return result;
  }

  private persist(): void {
    const now = new Date().toISOString();
    const writeAll = this.db.transaction(() => {
      this.db
        .prepare("INSERT INTO app_state (key, value) VALUES ('app', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .run(JSON.stringify({ preferences: this.data.preferences, scanner: this.data.scanner }));
      this.db.prepare("DELETE FROM cache").run();
      const cacheInsert = this.db.prepare("INSERT INTO cache (key, value, updated_at) VALUES (?, ?, ?)");
      for (const [key, value] of Object.entries(this.data.cache)) {
        cacheInsert.run(key, JSON.stringify(value), now);
      }
      this.db.prepare("DELETE FROM sync_queue").run();
      const queueInsert = this.db.prepare(`
        INSERT INTO sync_queue (id, idempotency_key, status, next_attempt_at, created_at, payload)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const operation of this.data.queue) {
        queueInsert.run(
          operation.id,
          operation.idempotencyKey,
          operation.status,
          operation.nextAttemptAt ?? null,
          operation.createdAt,
          JSON.stringify(operation),
        );
      }
    });
    try {
      writeAll();
    } catch (error) {
      reportStorageFailure("local", this.filePath, error);
    }
  }

  close(): void {
    this.db.close();
  }
}
