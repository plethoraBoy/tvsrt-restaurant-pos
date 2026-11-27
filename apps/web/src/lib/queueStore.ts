import { createUuid } from "@restaurant-pos/business-logic";
import type { BackendOrderBody } from "@restaurant-pos/pos-core";
import type { ConflictResolution } from "@restaurant-pos/types";
import type { IndexedCollection } from "./idb";
import { dexieCollection, offlineDb } from "./offline/db";

/** The legacy localStorage key, kept only for one-time migration. */
export const LEGACY_QUEUE_KEY = "pos_offline_queue";

export const QUEUE_DATABASE_NAME = "pos-offline-queue";
export const QUEUE_STORE_NAME = "operations";
export const QUEUE_DATABASE_VERSION = 1;

export const QUEUE_STATUSES = ["pending", "syncing", "synced", "conflict", "failed"] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

/** Supported outbox mutations. Both replay through the shared sync engine. */
export const OUTBOX_OPERATIONS = ["CREATE_ORDER", "RECORD_PAYMENT"] as const;
export type OutboxOperation = (typeof OUTBOX_OPERATIONS)[number];

export type PaymentMethod = "CASH" | "UPI" | "QR" | "CARD" | "ONLINE" | "BANK_TRANSFER";

/** Body accepted by the existing POST /payments endpoint (rupees, not paise). */
export interface RecordPaymentBody {
  orderId: string;
  method: PaymentMethod | string;
  amount: number;
  reference?: string;
}

export type OutboxBody = BackendOrderBody | RecordPaymentBody;

/** Discriminates payment entries without giving orders a new required field. */
export function isRecordPaymentBody(body: OutboxBody): body is RecordPaymentBody {
  const candidate = body as RecordPaymentBody;
  return (
    typeof candidate?.orderId === "string" &&
    typeof candidate?.method === "string" &&
    typeof candidate?.amount === "number" &&
    !Array.isArray((body as BackendOrderBody).items)
  );
}

/** Public shape kept from the original localStorage-backed module. */
export interface QueuedOrder {
  body: OutboxBody;
  idempotencyKey: string;
  queuedAt: number;
  operation?: OutboxOperation;
  /** Provisional reference shown to the cashier until the server receipt exists. */
  localReceiptReference?: string;
}

/** Callers may omit queuedAt; the store stamps it on first persistence. */
export type QueueInput = Pick<QueuedOrder, "body" | "idempotencyKey"> &
  Partial<Pick<QueuedOrder, "queuedAt" | "operation" | "localReceiptReference">>;

export interface ConflictMetadata {
  localVersion: number;
  remoteVersion: number;
  resolution: ConflictResolution;
  action: "USE_LOCAL" | "USE_REMOTE" | "MANUAL";
  detectedAt: number;
  message?: string;
}

/** Full durable record. Extra fields are additive so legacy callers still type-check. */
export interface QueueEntry extends QueuedOrder {
  id: string;
  status: QueueStatus;
  attempts: number;
  version: number;
  updatedAt: number;
  nextAttemptAt?: number;
  lastError?: string;
  lastSyncedAt?: number;
  conflict?: ConflictMetadata;
}

export type QueueEntryPatch = Partial<Omit<QueueEntry, "id" | "idempotencyKey" | "body" | "queuedAt">>;

export interface QueueSnapshot {
  status: QueueStatus;
  online: boolean;
  total: number;
  pending: number;
  syncing: number;
  synced: number;
  conflict: number;
  failed: number;
  nextRetryAt?: number;
  lastSyncedAt?: number;
  lastError?: string;
  storageError?: string;
}

let collectionPromise: Promise<IndexedCollection<QueueEntry>> | undefined;
let hydrationPromise: Promise<void> | undefined;
let migrationDone = false;
let storageError: string | undefined;
let onlineListenersAttached = false;

const entries = new Map<string, QueueEntry>();
const listeners = new Set<(snapshot: QueueSnapshot) => void>();
const pendingWrites = new Set<Promise<void>>();
let snapshotCache: QueueSnapshot | undefined;

export const EMPTY_QUEUE_SNAPSHOT: QueueSnapshot = {
  status: "synced",
  online: true,
  total: 0,
  pending: 0,
  syncing: 0,
  synced: 0,
  conflict: 0,
  failed: 0,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isQueueStatus(value: string): value is QueueStatus {
  return (QUEUE_STATUSES as readonly string[]).includes(value);
}

function toQueueStatus(value: unknown): QueueStatus {
  if (typeof value !== "string") return "pending";
  const lowered = value.toLowerCase();
  return isQueueStatus(lowered) ? lowered : "pending";
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function normalizeLegacy(value: unknown): QueuedOrder | null {
  if (!isRecord(value)) return null;
  const body = (value.body ?? value) as OutboxBody;
  const idempotencyKey = value.idempotencyKey;
  if (!isRecord(body) || typeof idempotencyKey !== "string") return null;
  const isPayment = isRecordPaymentBody(body);
  if (!isPayment && !Array.isArray((body as BackendOrderBody).items)) return null;
  const operation: OutboxOperation =
    value.operation === "RECORD_PAYMENT" || value.operation === "CREATE_ORDER"
      ? value.operation
      : isPayment
        ? "RECORD_PAYMENT"
        : "CREATE_ORDER";
  return {
    body,
    idempotencyKey,
    queuedAt: readNumber(value.queuedAt, Date.now()),
    operation,
    ...(readString(value.localReceiptReference) === undefined
      ? {}
      : { localReceiptReference: readString(value.localReceiptReference) }),
  };
}

function normalizeConflict(value: unknown): ConflictMetadata | undefined {
  if (!isRecord(value)) return undefined;
  const localVersion = readNumber(value.localVersion, Number.NaN);
  const remoteVersion = readNumber(value.remoteVersion, Number.NaN);
  const action = value.action;
  const resolution = value.resolution;
  if (!Number.isFinite(localVersion) || !Number.isFinite(remoteVersion)) return undefined;
  if (action !== "USE_LOCAL" && action !== "USE_REMOTE" && action !== "MANUAL") return undefined;
  if (resolution !== "SERVER_WINS" && resolution !== "LOCAL_WINS" && resolution !== "MANUAL") {
    return undefined;
  }
  return {
    localVersion,
    remoteVersion,
    action,
    resolution,
    detectedAt: readNumber(value.detectedAt, Date.now()),
    ...(readString(value.message) === undefined ? {} : { message: readString(value.message) }),
  };
}

function normalizeEntry(value: unknown): QueueEntry | null {
  const legacy = normalizeLegacy(value);
  if (!legacy || !isRecord(value)) return null;
  const queuedAt = legacy.queuedAt;
  return {
    ...legacy,
    id: readString(value.id) ?? createUuid(),
    status: toQueueStatus(value.status),
    attempts: Math.max(0, Math.floor(readNumber(value.attempts, 0))),
    version: Math.max(1, Math.floor(readNumber(value.version, 1))),
    updatedAt: readNumber(value.updatedAt, queuedAt),
    ...(readNumberOrUndefined(value.nextAttemptAt) === undefined
      ? {}
      : { nextAttemptAt: readNumberOrUndefined(value.nextAttemptAt) }),
    ...(readString(value.lastError) === undefined ? {} : { lastError: readString(value.lastError) }),
    ...(readNumberOrUndefined(value.lastSyncedAt) === undefined
      ? {}
      : { lastSyncedAt: readNumberOrUndefined(value.lastSyncedAt) }),
    ...(normalizeConflict(value.conflict) === undefined
      ? {}
      : { conflict: normalizeConflict(value.conflict) }),
  };
}

function readNumberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function collection(): Promise<IndexedCollection<QueueEntry>> {
  if (!collectionPromise) {
    collectionPromise = (async () => {
      if (!offlineDb.isOpen()) await offlineDb.open();
      return dexieCollection<QueueEntry>(offlineDb.table<QueueEntry, string>(QUEUE_STORE_NAME));
    })().catch((error: unknown) => {
      collectionPromise = undefined;
      throw error;
    });
  }
  return collectionPromise;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}

function recordStorageError(error: unknown): void {
  storageError = errorMessage(error, "Unknown IndexedDB queue error");
  invalidateSnapshot();
}

function trackWrite(operation: () => Promise<void>): void {
  const write = operation().catch((error: unknown) => {
    recordStorageError(error);
  });
  pendingWrites.add(write);
  void write.then(() => {
    pendingWrites.delete(write);
  });
}

/** Wait for all fire-and-forget IndexedDB writes started so far. Mainly for tests. */
export function waitForQueueWrites(): Promise<void> {
  if (pendingWrites.size === 0) return Promise.resolve();
  return Promise.all(Array.from(pendingWrites)).then(() => undefined);
}

function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function aggregateStatus(all: QueueEntry[]): QueueStatus {
  const has = (status: QueueStatus): boolean => all.some((entry) => entry.status === status);
  if (has("syncing")) return "syncing";
  if (has("conflict")) return "conflict";
  if (has("failed")) return "failed";
  if (has("pending")) return "pending";
  return "synced";
}

function invalidateSnapshot(): void {
  snapshotCache = undefined;
  const next = getQueueSnapshot();
  for (const listener of listeners) listener(next);
}

function attachOnlineListeners(): void {
  if (onlineListenersAttached || typeof window === "undefined") return;
  onlineListenersAttached = true;
  window.addEventListener("online", invalidateSnapshot);
  window.addEventListener("offline", invalidateSnapshot);
}

/** Stable snapshot object for React's useSyncExternalStore. */
export function getQueueSnapshot(): QueueSnapshot {
  if (snapshotCache) return snapshotCache;
  const all = Array.from(entries.values());
  const count = (status: QueueStatus): number =>
    all.reduce((total, entry) => total + (entry.status === status ? 1 : 0), 0);
  const retryTimes = all
    .map((entry) => entry.nextAttemptAt)
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => a - b);
  const syncedTimes = all
    .map((entry) => entry.lastSyncedAt)
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => b - a);
  const lastFailure = all
    .filter((entry) => entry.status === "failed" || entry.status === "conflict")
    .map((entry) => entry.lastError)
    .filter((value): value is string => typeof value === "string")
    .at(-1);

  snapshotCache = {
    status: aggregateStatus(all),
    online: isOnline(),
    total: all.length,
    pending: count("pending"),
    syncing: count("syncing"),
    synced: count("synced"),
    conflict: count("conflict"),
    failed: count("failed"),
    ...(retryTimes[0] === undefined ? {} : { nextRetryAt: retryTimes[0] }),
    ...(syncedTimes[0] === undefined ? {} : { lastSyncedAt: syncedTimes[0] }),
    ...(lastFailure === undefined ? {} : { lastError: lastFailure }),
    ...(storageError === undefined ? {} : { storageError }),
  };
  return snapshotCache;
}

export function subscribeQueue(listener: (snapshot: QueueSnapshot) => void): () => void {
  attachOnlineListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function createEntry(input: QueueInput): QueueEntry {
  const now = Date.now();
  return {
    body: input.body,
    idempotencyKey: input.idempotencyKey,
    queuedAt: input.queuedAt ?? now,
    operation: input.operation ?? (isRecordPaymentBody(input.body) ? "RECORD_PAYMENT" : "CREATE_ORDER"),
    ...(input.localReceiptReference ? { localReceiptReference: input.localReceiptReference } : {}),
    id: createUuid(),
    status: "pending",
    attempts: 0,
    version: 1,
    updatedAt: now,
  };
}

async function migrateLegacyQueue(): Promise<void> {
  if (migrationDone || typeof localStorage === "undefined") return;
  migrationDone = true;
  const raw = localStorage.getItem(LEGACY_QUEUE_KEY);
  if (!raw) return;

  let legacyEntries: QueuedOrder[] = [];
  try {
    const parsed: unknown = JSON.parse(raw);
    legacyEntries = Array.isArray(parsed)
      ? parsed
          .map(normalizeLegacy)
          .filter((entry): entry is QueuedOrder => entry !== null)
      : [];
  } catch (error) {
    recordStorageError(error);
    localStorage.removeItem(LEGACY_QUEUE_KEY);
    return;
  }

  for (const legacy of legacyEntries) {
    const duplicate = Array.from(entries.values()).some(
      (entry) => entry.idempotencyKey === legacy.idempotencyKey,
    );
    if (duplicate) continue;
    const entry = createEntry(legacy);
    await (await collection()).put(entry);
    entries.set(entry.id, entry);
  }
  localStorage.removeItem(LEGACY_QUEUE_KEY);
  invalidateSnapshot();
}

/** Load persisted entries into the synchronous cache. Safe to call repeatedly. */
export function hydrateQueue(): Promise<void> {
  attachOnlineListeners();
  if (!hydrationPromise) {
    hydrationPromise = (async () => {
      await migrateLegacyQueue();
      const stored = await (await collection()).getAll();
      entries.clear();
      for (const raw of stored) {
        const entry = normalizeEntry(raw);
        if (entry) entries.set(entry.id, entry);
      }
      invalidateSnapshot();
    })().catch((error: unknown) => {
      hydrationPromise = undefined;
      recordStorageError(error);
      throw error;
    });
  }
  return hydrationPromise;
}

export function findByIdempotencyKey(idempotencyKey: string): QueueEntry | undefined {
  return Array.from(entries.values()).find((entry) => entry.idempotencyKey === idempotencyKey);
}

export function getQueueEntry(id: string): QueueEntry | undefined {
  const entry = entries.get(id);
  return entry ? { ...entry } : undefined;
}

export function getAllEntries(): QueueEntry[] {
  return Array.from(entries.values())
    .map((entry) => ({ ...entry }))
    .sort((a, b) => a.queuedAt - b.queuedAt);
}

/** Entries still eligible for syncing (synced history is retained for UI status). */
export function getUnsyncedEntries(): QueueEntry[] {
  return getAllEntries().filter((entry) => entry.status !== "synced");
}

/** Legacy-returning view of the queue; kept compatible with the old localStorage module. */
export function getLegacyQueue(): QueuedOrder[] {
  return getUnsyncedEntries().map((entry) => ({
    body: entry.body,
    idempotencyKey: entry.idempotencyKey,
    queuedAt: entry.queuedAt,
  }));
}

export function enqueueEntry(input: QueueInput): QueueEntry {
  const existing = findByIdempotencyKey(input.idempotencyKey);
  if (existing) return { ...existing };
  const entry = createEntry(input);
  entries.set(entry.id, entry);
  invalidateSnapshot();
  trackWrite(async () => {
    await (await collection()).put(entry);
  });
  return { ...entry };
}

export async function enqueueEntryAsync(input: QueueInput): Promise<QueueEntry> {
  const entry = enqueueEntry(input);
  await waitForQueueWrites();
  return getQueueEntry(entry.id) ?? entry;
}

export function updateEntry(id: string, patch: QueueEntryPatch): QueueEntry | undefined {
  const current = entries.get(id);
  if (!current) return undefined;
  const updated: QueueEntry = {
    ...current,
    ...patch,
    id: current.id,
    idempotencyKey: current.idempotencyKey,
    body: current.body,
    queuedAt: current.queuedAt,
    updatedAt: patch.updatedAt ?? Date.now(),
  };
  entries.set(id, updated);
  invalidateSnapshot();
  trackWrite(async () => {
    await (await collection()).put(updated);
  });
  return { ...updated };
}

export function removeEntry(id: string): void {
  if (!entries.delete(id)) return;
  invalidateSnapshot();
  trackWrite(async () => {
    await (await collection()).delete(id);
  });
}

export function clearQueueEntries(): void {
  entries.clear();
  storageError = undefined;
  invalidateSnapshot();
  trackWrite(async () => {
    await (await collection()).clear();
  });
}

/**
 * Re-arms a failed/conflicted entry without granting a fresh retry budget.
 * `attempts` is deliberately preserved so manual retries cannot bypass
 * `maxAttempts` by repeatedly resetting the counter.
 */
export function retryQueueEntry(id: string): QueueEntry | undefined {
  return updateEntry(id, {
    status: "pending",
    lastError: undefined,
    nextAttemptAt: undefined,
    conflict: undefined,
  });
}

export function getStorageError(): string | undefined {
  return storageError;
}

export async function closeQueueDatabase(): Promise<void> {
  await waitForQueueWrites();
  const current = collectionPromise;
  collectionPromise = undefined;
  if (!current) return;
  const resolved = await current.catch(() => undefined);
  resolved?.close();
}

/** Test-only helper to make each case start from an empty in-memory cache. */
export function resetQueueStoreForTests(): void {
  entries.clear();
  hydrationPromise = undefined;
  migrationDone = false;
  storageError = undefined;
  snapshotCache = undefined;
  invalidateSnapshot();
}
