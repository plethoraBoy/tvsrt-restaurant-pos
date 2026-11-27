export type StorageOperation = "read" | "write" | "remove";

export interface StorageFailure {
  operation: StorageOperation;
  key: string;
  message: string;
  at: string;
  sequence: number;
}

let sequence = 0;
let lastFailure: StorageFailure | null = null;
const listeners = new Set<(failure: StorageFailure) => void>();

/**
 * Platform storage keeps working in memory when a native write fails so
 * offline queues are never dropped. The failure is recorded and broadcast for
 * diagnostics/UI instead of being silently treated as a successful write.
 */
export function reportStorageFailure(operation: StorageOperation, key: string, error: unknown): StorageFailure {
  sequence += 1;
  const failure: StorageFailure = {
    operation,
    key,
    message: error instanceof Error ? error.message : String(error),
    at: new Date().toISOString(),
    sequence
  };
  lastFailure = failure;
  for (const listener of listeners) {
    try {
      listener(failure);
    } catch {
      // A UI listener must never break storage.
    }
  }
  return failure;
}

export function getLastStorageFailure(): StorageFailure | null {
  return lastFailure;
}

export function getStorageFailureSequence(): number {
  return sequence;
}

export function subscribeStorageFailures(listener: (failure: StorageFailure) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test-only helper to keep module-level failure state isolated between cases. */
export function resetStorageFailures(): void {
  sequence = 0;
  lastFailure = null;
  listeners.clear();
}
