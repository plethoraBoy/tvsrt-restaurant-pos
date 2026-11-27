import { offlineDb, type CachedRecord } from "./db";
import { getAllEntries } from "@/lib/queueStore";

const CACHE_VERSION = 1;

type CachedTable = "cachedMenu" | "cachedTables" | "cachedSettings";

function table(name: CachedTable) {
  return offlineDb.table<CachedRecord<unknown>, string>(name);
}

/** Explicit offline read path: serve cached server data when the cache exists. */
export async function readCached<T>(name: CachedTable, key: string): Promise<T | undefined> {
  try {
    const record = await table(name).get(key);
    return record && record.version === CACHE_VERSION ? (record.value as T) : undefined;
  } catch {
    return undefined;
  }
}

/** Called by queries after a successful online fetch, never by offline writes. */
export async function writeCached<T>(name: CachedTable, key: string, value: T): Promise<void> {
  try {
    if (!offlineDb.isOpen()) await offlineDb.open();
    await table(name).put({
      key,
      value,
      updatedAt: Date.now(),
      version: CACHE_VERSION,
    });
  } catch {
    // Cache failures must never break the online path.
  }
}

export async function clearCache(): Promise<void> {
  await Promise.all([
    table("cachedMenu").clear(),
    table("cachedTables").clear(),
    table("cachedSettings").clear(),
  ]);
}

/** Ask the browser to avoid evicting the outbox/cache under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const storage = (navigator as Navigator & {
    storage?: { persist?: () => Promise<boolean>; persisted?: () => Promise<boolean> };
  }).storage;
  if (!storage?.persist) return false;
  try {
    return await storage.persist();
  } catch {
    return false;
  }
}

/** Diagnostic export for stuck outbox items; contains no tokens or PII payloads. */
export async function exportOfflineDiagnostics(): Promise<string> {
  const entries = getAllEntries().map((entry) => ({
    id: entry.id,
    type: "order",
    status: entry.status,
    attempts: entry.attempts,
    nextRetryAt: entry.nextAttemptAt,
    lastError: entry.lastError,
    queuedAt: entry.queuedAt,
    version: entry.version,
  }));
  const counts = {
    cachedMenu: await table("cachedMenu").count(),
    cachedTables: await table("cachedTables").count(),
    cachedSettings: await table("cachedSettings").count(),
  };
  return JSON.stringify({ entries, counts, exportedAt: new Date().toISOString() }, null, 2);
}
