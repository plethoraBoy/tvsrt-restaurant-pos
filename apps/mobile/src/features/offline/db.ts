/**
 * expo-sqlite persistence for the offline sale queue.
 *
 * Both tables have a UNIQUE clientId: even if two callers enqueue the same sale,
 * the database can only ever hold one row per logical order/payment.
 */

import { openDatabaseSync, type SQLiteBindValue, type SQLiteDatabase } from "expo-sqlite";
import type {
  OfflineOrderPatch,
  OfflineOrderRow,
  OfflinePaymentPatch,
  OfflinePaymentRow,
  QueueDatabase,
  QueueStatus,
} from "./types";

const DATABASE_NAME = "pos-offline-queue.db";

const CREATE_TABLES = `
  CREATE TABLE IF NOT EXISTS offline_orders (
    id TEXT PRIMARY KEY NOT NULL,
    clientId TEXT NOT NULL UNIQUE,
    payload TEXT NOT NULL,
    status TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    nextAttemptAt INTEGER NOT NULL DEFAULT 0,
    serverId TEXT,
    lastError TEXT
  );
  CREATE TABLE IF NOT EXISTS offline_payments (
    id TEXT PRIMARY KEY NOT NULL,
    clientId TEXT NOT NULL UNIQUE,
    orderClientId TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    nextAttemptAt INTEGER NOT NULL DEFAULT 0,
    lastError TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_offline_payments_order ON offline_payments(orderClientId);
`;

let database: SQLiteDatabase | null = null;
let initPromise: Promise<void> | null = null;

function getDatabase(): SQLiteDatabase {
  if (!database) database = openDatabaseSync(DATABASE_NAME);
  return database;
}

function asStatus(value: unknown): QueueStatus {
  const allowed: QueueStatus[] = ["PENDING", "SYNCING", "SYNCED", "FAILED", "CONFLICT"];
  return allowed.includes(value as QueueStatus) ? (value as QueueStatus) : "PENDING";
}

function toOrderRow(record: Record<string, unknown>): OfflineOrderRow {
  return {
    id: String(record.id),
    clientId: String(record.clientId),
    payload: String(record.payload),
    status: asStatus(record.status),
    attempts: Number(record.attempts) || 0,
    createdAt: String(record.createdAt),
    nextAttemptAt: Number(record.nextAttemptAt) || 0,
    serverId: typeof record.serverId === "string" ? record.serverId : null,
    lastError: typeof record.lastError === "string" ? record.lastError : null,
  };
}

function toPaymentRow(record: Record<string, unknown>): OfflinePaymentRow {
  return {
    id: String(record.id),
    clientId: String(record.clientId),
    orderClientId: String(record.orderClientId),
    payload: String(record.payload),
    status: asStatus(record.status),
    attempts: Number(record.attempts) || 0,
    createdAt: String(record.createdAt),
    nextAttemptAt: Number(record.nextAttemptAt) || 0,
    lastError: typeof record.lastError === "string" ? record.lastError : null,
  };
}

function patchColumns(
  patch: Record<string, unknown>,
  allowed: readonly string[],
): { sql: string; values: SQLiteBindValue[] } {
  const entries = Object.entries(patch).filter(([key, value]) => allowed.includes(key) && value !== undefined);
  if (entries.length === 0) return { sql: "", values: [] };
  return {
    sql: entries.map(([key]) => `${key} = ?`).join(", "),
    values: entries.map(([, value]) => (value ?? null) as SQLiteBindValue),
  };
}

const ORDER_PATCH_COLUMNS = ["status", "attempts", "nextAttemptAt", "serverId", "lastError", "payload"] as const;
const PAYMENT_PATCH_COLUMNS = ["status", "attempts", "nextAttemptAt", "lastError", "payload"] as const;

export const sqliteQueueDatabase: QueueDatabase = {
  init: async () => {
    if (!initPromise) initPromise = getDatabase().execAsync(CREATE_TABLES);
    await initPromise;
  },

  transaction: async <T>(task: () => Promise<T>): Promise<T> => {
    await sqliteQueueDatabase.init();
    let result: T | undefined;
    await getDatabase().withTransactionAsync(async () => {
      result = await task();
    });
    return result as T;
  },

  getOrder: async (clientId) => {
    await sqliteQueueDatabase.init();
    const row = await getDatabase().getFirstAsync<Record<string, unknown>>(
      "SELECT * FROM offline_orders WHERE clientId = ?",
      clientId,
    );
    return row ? toOrderRow(row) : null;
  },

  getPayment: async (clientId) => {
    await sqliteQueueDatabase.init();
    const row = await getDatabase().getFirstAsync<Record<string, unknown>>(
      "SELECT * FROM offline_payments WHERE clientId = ?",
      clientId,
    );
    return row ? toPaymentRow(row) : null;
  },

  insertOrder: async (row) => {
    const result = await getDatabase().runAsync(
      `INSERT OR IGNORE INTO offline_orders
        (id, clientId, payload, status, attempts, createdAt, nextAttemptAt, serverId, lastError)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.clientId,
      row.payload,
      row.status,
      row.attempts,
      row.createdAt,
      row.nextAttemptAt,
      row.serverId,
      row.lastError,
    );
    return result.changes > 0;
  },

  insertPayment: async (row) => {
    const result = await getDatabase().runAsync(
      `INSERT OR IGNORE INTO offline_payments
        (id, clientId, orderClientId, payload, status, attempts, createdAt, nextAttemptAt, lastError)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.clientId,
      row.orderClientId,
      row.payload,
      row.status,
      row.attempts,
      row.createdAt,
      row.nextAttemptAt,
      row.lastError,
    );
    return result.changes > 0;
  },

  listOrders: async () => {
    await sqliteQueueDatabase.init();
    const rows = await getDatabase().getAllAsync<Record<string, unknown>>(
      "SELECT * FROM offline_orders ORDER BY createdAt ASC, clientId ASC",
    );
    return rows.map(toOrderRow);
  },

  listPayments: async () => {
    await sqliteQueueDatabase.init();
    const rows = await getDatabase().getAllAsync<Record<string, unknown>>(
      "SELECT * FROM offline_payments ORDER BY createdAt ASC, clientId ASC",
    );
    return rows.map(toPaymentRow);
  },

  updateOrder: async (clientId, patch: OfflineOrderPatch) => {
    await sqliteQueueDatabase.init();
    const { sql, values } = patchColumns(patch as Record<string, unknown>, ORDER_PATCH_COLUMNS);
    if (!sql) return;
    await getDatabase().runAsync(`UPDATE offline_orders SET ${sql} WHERE clientId = ?`, ...values, clientId);
  },

  updatePayment: async (clientId, patch: OfflinePaymentPatch) => {
    await sqliteQueueDatabase.init();
    const { sql, values } = patchColumns(patch as Record<string, unknown>, PAYMENT_PATCH_COLUMNS);
    if (!sql) return;
    await getDatabase().runAsync(`UPDATE offline_payments SET ${sql} WHERE clientId = ?`, ...values, clientId);
  },

  pendingCount: async () => {
    await sqliteQueueDatabase.init();
    const orders = await getDatabase().getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM offline_orders WHERE status != 'SYNCED'",
    );
    const payments = await getDatabase().getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM offline_payments WHERE status != 'SYNCED'",
    );
    return Number(orders?.count ?? 0) + Number(payments?.count ?? 0);
  },
};
