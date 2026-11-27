import type { BackendOrderBody } from "@restaurant-pos/pos-core";
import api from "./api";
import {
  clearQueueEntries,
  enqueueEntry,
  getLegacyQueue,
  isRecordPaymentBody,
  waitForQueueWrites,
  type OutboxBody,
  type QueueEntry,
  type QueuedOrder,
  type RecordPaymentBody,
} from "./queueStore";
import {
  createSyncEngine,
  toSyncTransportResult,
  type SyncEngine,
  type SyncReport,
  type SyncRequest,
  type SyncTransportResult,
} from "./syncEngine";

export type {
  ConflictMetadata,
  OutboxBody,
  OutboxOperation,
  PaymentMethod,
  QueueEntry,
  QueueEntryPatch,
  QueueInput,
  QueueSnapshot,
  QueueStatus,
  QueuedOrder,
  RecordPaymentBody,
} from "./queueStore";
export { isRecordPaymentBody, OUTBOX_OPERATIONS } from "./queueStore";
export {
  closeQueueDatabase,
  EMPTY_QUEUE_SNAPSHOT,
  enqueueEntry,
  enqueueEntryAsync,
  findByIdempotencyKey,
  getAllEntries,
  getQueueEntry,
  getQueueSnapshot,
  getStorageError,
  getUnsyncedEntries,
  hydrateQueue,
  LEGACY_QUEUE_KEY,
  QUEUE_DATABASE_NAME,
  QUEUE_STATUSES,
  QUEUE_STORE_NAME,
  removeEntry,
  resetQueueStoreForTests,
  retryQueueEntry,
  subscribeQueue,
  updateEntry,
  waitForQueueWrites,
} from "./queueStore";
export {
  backoffDelayMs,
  classifyIdempotencyConflict,
  createSyncEngine,
  createSyncReport,
  parseConflictError,
  resolveConflict,
  resolveQueueConflict,
  retryDelayMs,
  SyncBatchError,
  toSyncTransportResult,
  type BackoffOptions,
  type ConflictResolutionOutcome,
  type DetectedConflict,
  type IdempotencyConflictKind,
  type RetryOptions,
  type SyncEngine,
  type SyncEngineOptions,
  type SyncItemResult,
  type SyncOptions,
  type SyncReport,
  type SyncRequest,
  type SyncTransport,
  type SyncTransportResult,
  type VersionSnapshot,
} from "./syncEngine";

/** Original API: queue an outbox mutation without blocking the caller. */
export function enqueue(order: { body: OutboxBody; idempotencyKey: string }): void {
  enqueueEntry(order);
}

/** Original API: synchronous read of the in-memory mirror of the durable queue. */
export function getQueue(): QueuedOrder[] {
  return getLegacyQueue();
}

/** Original API: remove every queued record, including sync history. */
export function clearQueue(): void {
  clearQueueEntries();
}

/** Aliases for callers that prefer the shorter verb names. */
export const list = getQueue;
export const clear = clearQueue;

export interface SyncQueueOptions {
  conflictResolution?: "SERVER_WINS" | "LOCAL_WINS" | "MANUAL";
  force?: boolean;
  throwOnFailure?: boolean;
}

/**
 * Original API compatibility wrapper. The transport keeps the two-argument
 * signature used by PosTerminal; failures are reported in the returned report
 * and persisted on each queue entry instead of being silently dropped.
 */
export async function syncQueue(
  apiPost: (body: BackendOrderBody, idempotencyKey: string) => Promise<unknown>,
  options: SyncQueueOptions = {},
): Promise<SyncReport> {
  const engine = createSyncEngine({
    transport: async (request: SyncRequest): Promise<SyncTransportResult> =>
      toSyncTransportResult(
        await apiPost(request.body as BackendOrderBody, request.idempotencyKey),
      ),
    conflictResolution: options.conflictResolution,
    throwOnFailure: options.throwOnFailure,
  });
  return engine.sync({ force: options.force, throwOnFailure: options.throwOnFailure });
}

/**
 * Replays an outbox entry against the existing HTTP endpoints. RECORD_PAYMENT
 * uses the same Idempotency-Key contract as CREATE_ORDER; no new backend route
 * is involved.
 */
export function webSyncTransport(request: SyncRequest): Promise<SyncTransportResult> {
  const payment: RecordPaymentBody | undefined =
    request.operation === "RECORD_PAYMENT" || isRecordPaymentBody(request.body)
      ? (request.body as RecordPaymentBody)
      : undefined;
  const [url, body] = payment
    ? ["/payments", payment as unknown as RecordPaymentBody]
    : ["/orders", request.body];
  return api
    .post(url, body, { headers: { "Idempotency-Key": request.idempotencyKey } })
    .then(toSyncTransportResult);
}

let webEngine: SyncEngine | undefined;

/** Shared engine used by the SyncStatus UI; tests can inject their own engine. */
export function getWebSyncEngine(): SyncEngine {
  if (!webEngine) {
    webEngine = createSyncEngine({ transport: webSyncTransport });
  }
  return webEngine;
}

/** Test helper: drop the cached web engine so a new one is created on demand. */
export function resetWebSyncEngineForTests(): void {
  webEngine?.stop();
  webEngine = undefined;
}

/** Legacy callers can still await outstanding writes if they need durability. */
export async function flushQueue(): Promise<void> {
  await waitForQueueWrites();
}

/** Retyped helper for tests that need a concrete durable entry. */
export function asQueueEntry(entry: QueuedOrder): QueueEntry | undefined {
  return "id" in entry ? (entry as QueueEntry) : undefined;
}
