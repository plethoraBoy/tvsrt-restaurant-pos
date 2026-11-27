export type StorageScope = "local" | "secure";

export interface StorageFailure {
  scope: StorageScope;
  key: string;
  message: string;
  at: string;
  sequence: number;
}

let sequence = 0;
let lastFailure: StorageFailure | null = null;
const listeners = new Set<(failure: StorageFailure) => void>();

/**
 * Storage writes stay in memory when persistence fails so offline work is not
 * lost, but the failure is recorded and broadcast instead of being swallowed.
 */
export function reportStorageFailure(scope: StorageScope, key: string, error: unknown): StorageFailure {
  sequence += 1;
  const failure: StorageFailure = {
    scope,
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
      // A renderer listener must never break persistence.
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
