import { createOfflineOperation, nextSyncStatus } from "@restaurant-pos/business-logic";
import { SYNC_CONFIG } from "@restaurant-pos/shared";
import type { SyncStatus } from "@restaurant-pos/types";
import type { QueueOperationRequest, SerializedOfflineOperation, SyncStatusView } from "../shared/contract";

export interface QueueStore {
  getSnapshot(): { queue: SerializedOfflineOperation[] };
  update<T>(mutator: (data: { queue: SerializedOfflineOperation[] }) => T): T;
}

export function retryDelayMs(attempts: number): number {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(SYNC_CONFIG.maxDelayMs, SYNC_CONFIG.baseDelayMs * 2 ** exponent);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Durable offline queue with idempotency keys and shared backoff rules. */
export class OfflineQueue {
  private listeners = new Set<() => void>();
  private lastSyncedAt: string | undefined;

  constructor(private readonly store: QueueStore) {
    this.recoverInterruptedOperations();
  }

  /**
   * A process exit during an HTTP request can leave an operation marked SYNCING on disk.
   * There is no live request to settle it, so requeue it on startup rather than losing it.
   */
  private recoverInterruptedOperations(): void {
    const interrupted = this.store
      .getSnapshot()
      .queue.some((operation) => operation.status === "SYNCING");
    if (!interrupted) return;

    this.store.update((data) => {
      for (const operation of data.queue) {
        if (operation.status !== "SYNCING") continue;
        operation.status = "PENDING";
        operation.lastError = "Interrupted by application restart";
        operation.nextAttemptAt = undefined;
      }
    });
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  enqueue(input: QueueOperationRequest): SerializedOfflineOperation {
    const key = input.payload.idempotencyKey;
    const operation = this.store.update((data) => {
      const existing = data.queue.find((item) => item.idempotencyKey === key);
      if (existing) return clone(existing);

      const created = createOfflineOperation({
        type: input.type,
        payload: input.payload,
        idempotencyKey: key
      });
      const serialized: SerializedOfflineOperation = { ...created };
      data.queue.push(serialized);
      return serialized;
    });

    this.emit();
    return operation;
  }

  list(): SerializedOfflineOperation[] {
    return this.store
      .getSnapshot()
      .queue.slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  remove(id: string): void {
    this.store.update((data) => {
      data.queue = data.queue.filter((item) => item.id !== id);
    });
    this.emit();
  }

  clear(): void {
    this.store.update((data) => {
      data.queue = [];
    });
    this.emit();
  }

  markSyncing(id: string): void {
    this.store.update((data) => {
      const operation = data.queue.find((item) => item.id === id);
      if (operation) operation.status = "SYNCING";
    });
    this.emit();
  }

  markSynced(id: string): void {
    this.store.update((data) => {
      data.queue = data.queue.filter((item) => item.id !== id);
    });
    this.lastSyncedAt = new Date().toISOString();
    this.emit();
  }

  markFailed(id: string, error: string): void {
    this.store.update((data) => {
      const operation = data.queue.find((item) => item.id === id);
      if (!operation) return;
      operation.attempts += 1;
      operation.lastError = error.slice(0, 500);
      operation.status = nextSyncStatus(operation.attempts, SYNC_CONFIG.maxAttempts);
      operation.nextAttemptAt =
        operation.status === "FAILED"
          ? undefined
          : new Date(Date.now() + retryDelayMs(operation.attempts)).toISOString();
    });
    this.emit();
  }

  retry(id?: string): void {
    this.store.update((data) => {
      for (const operation of data.queue) {
        if (operation.status === "SYNCING") continue;
        if (id && operation.id !== id) continue;
        operation.attempts = 0;
        operation.status = "PENDING";
        operation.lastError = undefined;
        operation.nextAttemptAt = undefined;
      }
    });
    this.emit();
  }

  dueOperations(now = Date.now()): SerializedOfflineOperation[] {
    return this.list()
      .filter((operation) => operation.status === "PENDING")
      .filter((operation) => !operation.nextAttemptAt || Date.parse(operation.nextAttemptAt) <= now)
      .slice(0, SYNC_CONFIG.batchSize);
  }

  getSyncStatus(online: boolean): SyncStatusView {
    const operations = this.list();
    const count = (status: SyncStatus): number => operations.filter((item) => item.status === status).length;
    const pending = count("PENDING");
    const syncing = count("SYNCING");
    const failed = count("FAILED");
    const conflict = count("CONFLICT");

    let status: SyncStatus = "SYNCED";
    if (syncing > 0) status = "SYNCING";
    else if (conflict > 0) status = "CONFLICT";
    else if (failed > 0) status = "FAILED";
    else if (pending > 0) status = "PENDING";

    const retryCandidates = operations
      .filter((item) => item.nextAttemptAt && (item.status === "PENDING" || item.status === "FAILED"))
      .map((item) => item.nextAttemptAt as string)
      .sort();

    const lastError = operations
      .slice()
      .reverse()
      .find((item) => item.status === "FAILED" && item.lastError)?.lastError;

    return {
      status,
      online,
      pending,
      syncing,
      failed,
      ...(retryCandidates[0] ? { nextRetryAt: retryCandidates[0] } : {}),
      ...(this.lastSyncedAt ? { lastSyncedAt: this.lastSyncedAt } : {}),
      ...(lastError ? { lastError } : {})
    };
  }
}
