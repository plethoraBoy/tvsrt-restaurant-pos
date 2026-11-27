import { SYNC_CONFIG } from "@restaurant-pos/shared";
import type { ConflictResolution } from "@restaurant-pos/types";
import { captureWebException } from "./monitoring";
import {
  getAllEntries,
  getQueueSnapshot,
  getQueueEntry,
  hydrateQueue,
  retryQueueEntry,
  subscribeQueue,
  updateEntry,
  type ConflictMetadata,
  type OutboxBody,
  type OutboxOperation,
  type QueueEntry,
  type QueueSnapshot,
  type QueueStatus,
} from "./queueStore";

/** Shared backoff: 1s, 2s, 4s, ... capped at 60s. */
export interface BackoffOptions {
  baseDelayMs?: number;
  maxDelayMs?: number;
}

export function retryDelayMs(attempt: number, options: BackoffOptions = {}): number {
  const base = options.baseDelayMs ?? SYNC_CONFIG.baseDelayMs;
  const max = options.maxDelayMs ?? SYNC_CONFIG.maxDelayMs;
  const exponent = Math.min(Math.max(0, Math.floor(attempt) - 1), 62);
  return Math.min(max, base * 2 ** exponent);
}

export const backoffDelayMs = retryDelayMs;

export interface VersionSnapshot {
  version: number;
  updatedAt?: number;
}

export interface ConflictResolutionOutcome {
  action: "USE_LOCAL" | "USE_REMOTE" | "MANUAL";
  version: number;
}

/**
 * Conflict rules:
 * - SERVER_WINS accepts the remote version.
 * - LOCAL_WINS bumps the local record so it can be retried with the same key.
 * - MANUAL never overwrites blindly: equal (or newer local) versions stay MANUAL,
 *   a strictly newer remote version can be accepted.
 */
export function resolveQueueConflict(
  local: VersionSnapshot,
  remote: VersionSnapshot,
  resolution: ConflictResolution,
): ConflictResolutionOutcome {
  if (resolution === "SERVER_WINS") {
    return { action: "USE_REMOTE", version: remote.version };
  }
  if (resolution === "LOCAL_WINS") {
    return { action: "USE_LOCAL", version: remote.version + 1 };
  }
  if (local.version === remote.version) {
    return { action: "MANUAL", version: local.version };
  }
  if (remote.version > local.version) {
    return { action: "USE_REMOTE", version: remote.version };
  }
  return { action: "MANUAL", version: local.version };
}

export const resolveConflict = resolveQueueConflict;

export interface SyncRequest {
  id: string;
  body: OutboxBody;
  operation: OutboxOperation;
  idempotencyKey: string;
  attempts: number;
  version: number;
  queuedAt: number;
}

export interface SyncTransportResult {
  version?: number;
  updatedAt?: number;
  server?: unknown;
}

export type SyncTransport = (request: SyncRequest) => Promise<SyncTransportResult | void>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function findNumber(value: unknown, keys: readonly string[], depth = 0): number | undefined {
  if (depth > 4 || value === null || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findNumber(item, keys, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isRecord(value)) return undefined;
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
    if (typeof candidate === "string" && /^\d+$/.test(candidate)) return Number(candidate);
  }
  for (const nested of Object.values(value)) {
    const found = findNumber(nested, keys, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function findString(value: unknown, keys: readonly string[], depth = 0): string | undefined {
  if (depth > 4 || value === null || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findString(item, keys, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isRecord(value)) return undefined;
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === "string" && candidate.length > 0) return candidate;
  }
  for (const nested of Object.values(value)) {
    const found = findString(nested, keys, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Normalize arbitrary API responses into the small transport result the engine needs. */
export function toSyncTransportResult(value: unknown): SyncTransportResult {
  return {
    version: findNumber(value, ["version", "orderVersion"]),
    updatedAt: findNumber(value, ["updatedAt", "serverUpdatedAt"]),
    server: value,
  };
}

export interface DetectedConflict {
  message: string;
  localVersion?: number;
  remoteVersion?: number;
}

function conflictStatus(value: unknown): boolean {
  if (typeof value === "number") return value === 409;
  if (typeof value !== "string") return false;
  const normalized = value.toUpperCase();
  return normalized === "409" || normalized === "CONFLICT" || normalized === "VERSION_CONFLICT";
}

function hasConflictMarker(error: Record<string, unknown>): boolean {
  return (
    conflictStatus(error.status) ||
    conflictStatus(error.statusCode) ||
    conflictStatus(error.code) ||
    conflictStatus(error.error)
  );
}

export type IdempotencyConflictKind = "in-progress" | "previous-failure";

/**
 * The backend also returns 409 for idempotency-key bookkeeping. Those are not
 * version conflicts: an in-flight key can succeed on a later retry, while a
 * previously failed key is terminal and needs a new key. Neither should ever
 * surface as a manual version-conflict in the sync UI.
 */
export function classifyIdempotencyConflict(error: unknown): IdempotencyConflictKind | null {
  const message =
    findString(error, ["message", "error", "detail", "reason"]) ??
    (typeof error === "string" ? error : undefined);
  if (!message) return null;
  const normalized = message.toLowerCase();
  if (normalized.includes("still in progress")) return "in-progress";
  if (normalized.includes("previously failed")) return "previous-failure";
  return null;
}

/** Recognize 409/version conflicts from plain errors or axios-like error objects. */
export function parseConflictError(error: unknown): DetectedConflict | null {
  if (classifyIdempotencyConflict(error)) return null;
  if (isRecord(error) && hasConflictMarker(error)) {
    return {
      message: findString(error, ["message"]) ?? "Version conflict",
      localVersion: findNumber(error, ["localVersion"]),
      remoteVersion: findNumber(error, ["remoteVersion", "serverVersion", "version"]),
    };
  }
  if (isRecord(error) && isRecord(error.response) && hasConflictMarker(error.response)) {
    return {
      message: findString(error.response, ["message", "error"]) ?? "Version conflict",
      localVersion: findNumber(error.response, ["localVersion"]),
      remoteVersion: findNumber(error.response, ["remoteVersion", "serverVersion", "version"]),
    };
  }
  return null;
}

function errorMessage(error: unknown, fallback = "Offline sync failed"): string {
  if (error instanceof Error && error.message) return error.message;
  if (isRecord(error)) {
    const message = findString(error, ["message", "error", "detail"]);
    if (message) return message;
  }
  if (typeof error === "string" && error.length > 0) return error;
  return fallback;
}

export interface SyncItemResult {
  id: string;
  idempotencyKey: string;
  status: QueueStatus;
  version?: number;
  error?: string;
  conflict?: ConflictMetadata;
}

export interface SyncReport {
  processed: number;
  succeeded: number;
  failed: number;
  conflicts: number;
  skipped: number;
  results: SyncItemResult[];
}

function emptyReport(skipped = 0): SyncReport {
  return { processed: 0, succeeded: 0, failed: 0, conflicts: 0, skipped, results: [] };
}

function addResult(report: SyncReport, result: SyncItemResult): void {
  report.processed += 1;
  if (result.status === "synced") report.succeeded += 1;
  if (result.status === "conflict") report.conflicts += 1;
  if (result.status === "failed" || result.status === "pending") report.failed += 1;
  report.results.push(result);
}

export class SyncBatchError extends Error {
  constructor(readonly report: SyncReport) {
    super(`Offline sync finished with ${report.failed} failed item(s)`);
    this.name = "SyncBatchError";
  }
}

export interface SyncEngineOptions extends BackoffOptions {
  transport: SyncTransport;
  conflictResolution?: ConflictResolution;
  maxAttempts?: number;
  batchSize?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  throwOnFailure?: boolean;
}

export interface SyncOptions {
  id?: string;
  force?: boolean;
  resolution?: ConflictResolution;
  now?: number;
  throwOnFailure?: boolean;
}

export type RetryOptions = {
  id?: string;
  resolution?: ConflictResolution;
  sync?: boolean;
  force?: boolean;
};

export interface SyncEngine {
  sync(options?: SyncOptions): Promise<SyncReport>;
  retry(options?: RetryOptions | string): Promise<SyncReport>;
  resolveConflict(id: string, resolution: ConflictResolution): Promise<SyncItemResult>;
  getSnapshot(): QueueSnapshot;
  getEntries(): QueueEntry[];
  subscribe(listener: (snapshot: QueueSnapshot) => void): () => void;
  start(options?: { intervalMs?: number; syncImmediately?: boolean }): () => void;
  stop(): void;
}

function applyResolution(
  entry: QueueEntry,
  metadata: ConflictMetadata,
  resolution: ConflictResolution,
  now: number,
): QueueEntry | undefined {
  const outcome = resolveQueueConflict(
    { version: entry.version, updatedAt: entry.updatedAt },
    { version: metadata.remoteVersion },
    resolution,
  );
  const updatedMetadata: ConflictMetadata = { ...metadata, resolution, action: outcome.action, detectedAt: now };

  if (outcome.action === "USE_REMOTE") {
    return updateEntry(entry.id, {
      status: "synced",
      version: metadata.remoteVersion,
      lastSyncedAt: now,
      lastError: undefined,
      nextAttemptAt: undefined,
      conflict: updatedMetadata,
    });
  }
  if (outcome.action === "USE_LOCAL") {
    return updateEntry(entry.id, {
      status: "pending",
      version: outcome.version,
      lastError: undefined,
      nextAttemptAt: now,
      conflict: undefined,
    });
  }
  return updateEntry(entry.id, {
    status: "conflict",
    version: outcome.version,
    lastError: metadata.message ?? entry.lastError ?? "Version conflict",
    nextAttemptAt: undefined,
    conflict: updatedMetadata,
  });
}

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  const clock = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const maxAttempts = options.maxAttempts ?? SYNC_CONFIG.maxAttempts;
  const batchSize = options.batchSize ?? SYNC_CONFIG.batchSize;
  let activeSync: Promise<SyncReport> | undefined;
  let stopControls: (() => void) | undefined;
  let activeLeases = 0;

  const isDue = (entry: QueueEntry, now: number, syncOptions: SyncOptions): boolean => {
    if (syncOptions.id && entry.id !== syncOptions.id) return false;
    if (entry.status === "synced" || entry.status === "syncing" || entry.status === "conflict") {
      return false;
    }
    if (syncOptions.force) return true;
    if (entry.status === "failed") return false;
    return entry.nextAttemptAt === undefined || entry.nextAttemptAt <= now;
  };

  const handleConflict = (
    entry: QueueEntry,
    conflict: DetectedConflict,
    syncOptions: SyncOptions,
    now: number,
  ): SyncItemResult => {
    const localVersion = conflict.localVersion ?? entry.version;
    const remoteVersion = conflict.remoteVersion ?? localVersion;
    const conflictMetadata: ConflictMetadata = {
      localVersion,
      remoteVersion,
      resolution: syncOptions.resolution ?? options.conflictResolution ?? "MANUAL",
      action: "MANUAL",
      detectedAt: now,
      message: conflict.message,
    };
    const updated = applyResolution(entry, conflictMetadata, conflictMetadata.resolution, now);
    const status = updated?.status ?? "conflict";
    return {
      id: entry.id,
      idempotencyKey: entry.idempotencyKey,
      status,
      version: updated?.version,
      error: conflict.message,
      conflict: updated?.conflict ?? conflictMetadata,
    };
  };

  const handleFailure = (
    entry: QueueEntry,
    attempt: number,
    error: unknown,
    now: number,
    failure: { terminal?: boolean } = {},
  ): SyncItemResult => {
    const message = errorMessage(error);
    const exhausted = failure.terminal === true || attempt >= maxAttempts;
    const updated = updateEntry(entry.id, {
      status: exhausted ? "failed" : "pending",
      lastError: message,
      nextAttemptAt: exhausted ? undefined : now + retryDelayMs(attempt, options),
    });
    return {
      id: entry.id,
      idempotencyKey: entry.idempotencyKey,
      status: updated?.status ?? (exhausted ? "failed" : "pending"),
      error: message,
    };
  };

  const syncEntry = async (
    entry: QueueEntry,
    syncOptions: SyncOptions,
    now: number,
  ): Promise<SyncItemResult> => {
    const attempt = entry.attempts + 1;
    if (entry.attempts >= maxAttempts) {
      return handleFailure(entry, entry.attempts, new Error("Maximum sync attempts reached"), now, {
        terminal: true,
      });
    }
    const inFlight = updateEntry(entry.id, {
      status: "syncing",
      attempts: attempt,
      lastError: undefined,
    });
    if (!inFlight) {
      return {
        id: entry.id,
        idempotencyKey: entry.idempotencyKey,
        status: "failed",
        error: "Queue entry disappeared during sync",
      };
    }

    try {
      const result = toSyncTransportResult(
        await options.transport({
          id: entry.id,
          body: entry.body,
          operation: entry.operation ?? "CREATE_ORDER",
          idempotencyKey: entry.idempotencyKey,
          attempts: attempt,
          version: entry.version,
          queuedAt: entry.queuedAt,
        }),
      );
      const remoteVersion = result.version;
      const finalVersion =
        remoteVersion !== undefined && remoteVersion > entry.version ? remoteVersion : entry.version;
      const updated = updateEntry(entry.id, {
        status: "synced",
        version: finalVersion,
        lastSyncedAt: now,
        lastError: undefined,
        nextAttemptAt: undefined,
        conflict: undefined,
      });
      return {
        id: entry.id,
        idempotencyKey: entry.idempotencyKey,
        status: "synced",
        version: updated?.version ?? finalVersion,
      };
    } catch (error) {
      const idempotency = classifyIdempotencyConflict(error);
      if (idempotency) {
        // "still in progress" is retried with the same key; "previously failed"
        // is terminal because the backend will reject that key forever.
        return handleFailure(entry, attempt, error, now, {
          terminal: idempotency === "previous-failure",
        });
      }
      const conflict = parseConflictError(error);
      if (conflict) return handleConflict(entry, conflict, syncOptions, now);
      return handleFailure(entry, attempt, error, now);
    }
  };

  const performSync = async (syncOptions: SyncOptions): Promise<SyncReport> => {
    await hydrateQueue();
    const now = syncOptions.now ?? clock();
    const all = getAllEntries();

    if (syncOptions.id && syncOptions.resolution) {
      const targeted = all.find(
        (entry) => entry.id === syncOptions.id && entry.status === "conflict",
      );
      if (targeted?.conflict) {
        applyResolution(targeted, targeted.conflict, syncOptions.resolution, now);
      }
    }

    const due = all.filter((entry) => isDue(entry, now, syncOptions)).slice(0, batchSize);
    const report = emptyReport(all.length - due.length);
    for (const entry of due) {
      addResult(report, await syncEntry(entry, syncOptions, now));
    }

    if (report.failed > 0 && (syncOptions.throwOnFailure ?? options.throwOnFailure ?? false)) {
      throw new SyncBatchError(report);
    }
    return report;
  };

  const engine: SyncEngine = {
    sync(syncOptions = {}) {
      const run: () => Promise<SyncReport> = () => performSync(syncOptions);
      // Web Locks serialise syncs across tabs; the module-level guard still
      // coalesces callers within this tab when locks are unavailable.
      const nav =
        typeof navigator === "undefined"
          ? undefined
          : (navigator as unknown as {
              locks?: {
                request(name: string, callback: () => Promise<SyncReport>): Promise<SyncReport>;
              };
            });
      if (nav?.locks?.request) {
        const pending: Promise<SyncReport> = nav.locks.request("skyview-pos-sync", run);
        activeSync = pending;
        void pending.then(
          () => {
            if (activeSync === pending) activeSync = undefined;
          },
          () => {
            if (activeSync === pending) activeSync = undefined;
          },
        );
        return pending;
      }
      if (activeSync) return activeSync;
      const pending = run().finally(() => {
        activeSync = undefined;
      });
      activeSync = pending;
      return pending;
    },

    async retry(retryOptions = {}) {
      const normalized: RetryOptions =
        typeof retryOptions === "string" ? { id: retryOptions } : retryOptions;
      await hydrateQueue();
      const now = clock();
      for (const entry of getAllEntries()) {
        if (normalized.id && entry.id !== normalized.id) continue;
        if (!normalized.force && entry.status !== "failed" && entry.status !== "conflict") continue;
        if (entry.status === "conflict" && normalized.resolution && entry.conflict) {
          applyResolution(entry, entry.conflict, normalized.resolution, now);
        } else {
          retryQueueEntry(entry.id);
        }
      }
      if (normalized.sync) {
        return engine.sync({ id: normalized.id, force: true, now });
      }
      return emptyReport();
    },

    async resolveConflict(id, resolution) {
      await hydrateQueue();
      const entry = getQueueEntry(id);
      if (!entry || entry.status !== "conflict" || !entry.conflict) {
        throw new Error(`No conflict found for queue entry ${id}`);
      }
      const updated = applyResolution(entry, entry.conflict, resolution, clock());
      return {
        id: entry.id,
        idempotencyKey: entry.idempotencyKey,
        status: updated?.status ?? "conflict",
        version: updated?.version,
        conflict: updated?.conflict,
      };
    },

    getSnapshot: getQueueSnapshot,
    getEntries: getAllEntries,
    subscribe: subscribeQueue,

    start(startOptions = {}) {
      // One set of timer/listeners per engine, leased by every caller. The
      // provider leases it for the whole app; SyncStatus can lease it again on
      // /settings without creating a second timer or duplicate handlers.
      if (!stopControls) {
        const run = () => {
          void engine.sync().catch((error: unknown) => {
            captureWebException(error, { operation: "sync" });
            console.error("Offline sync failed", error);
          });
        };
        const onOnline = () => run();
        const onVisible = () => {
          if (typeof document !== "undefined" && !document.hidden) run();
        };
        const intervalMs = startOptions.intervalMs ?? 15_000;
        const timer = typeof setInterval === "function" ? setInterval(run, intervalMs) : undefined;
        if (typeof window !== "undefined") {
          window.addEventListener("online", onOnline);
          document.addEventListener("visibilitychange", onVisible);
        }
        if (startOptions.syncImmediately) run();
        stopControls = () => {
          if (typeof window !== "undefined") {
            window.removeEventListener("online", onOnline);
            document.removeEventListener("visibilitychange", onVisible);
          }
          if (timer !== undefined) clearInterval(timer);
          stopControls = undefined;
          activeLeases = 0;
        };
      }
      activeLeases += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        activeLeases = Math.max(0, activeLeases - 1);
        if (activeLeases === 0) stopControls?.();
      };
    },

    stop() {
      stopControls?.();
    },
  };

  // Referenced only to keep the injected sleeper available for future incremental
  // sync modes; it is intentionally not used by the single-pass `sync` call.
  void sleep;
  return engine;
}

/** Convenience helper for callers that just need one transport-driven pass. */
export function createSyncReport(processed = 0): SyncReport {
  return emptyReport(processed);
}
