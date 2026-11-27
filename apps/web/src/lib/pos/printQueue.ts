import { createUuid } from "@restaurant-pos/business-logic";
import type { IndexedCollection } from "@/lib/idb";
import { captureWebException } from "@/lib/monitoring";
import { dexieCollection, offlineDb } from "@/lib/offline/db";

/**
 * Durable print outbox. A print job is persisted before it is attempted so a
 * reload, a crashed print window, or a printer restart cannot silently drop a
 * KOT or a receipt. State lives in the same IndexedDB database as the offline
 * operation outbox, in its own `printJobs` table.
 */
export const PRINT_JOB_TYPES = ["KOT", "RECEIPT"] as const;
export type PrintJobType = (typeof PRINT_JOB_TYPES)[number];

export const PRINT_JOB_STATUSES = ["pending", "printing", "printed", "failed"] as const;
export type PrintJobStatus = (typeof PRINT_JOB_STATUSES)[number];

export interface PrintJobPayload {
  title?: string;
  text?: string;
  locale?: string;
  orderId?: string;
  orderNumber?: string;
  [key: string]: unknown;
}

export interface PrintJob {
  id: string;
  type: PrintJobType;
  payload: PrintJobPayload;
  status: PrintJobStatus;
  attempts: number;
  createdAt: number;
  lastError?: string;
  reprintedAt?: number;
}

export type PrintJobInput = Pick<PrintJob, "type" | "payload"> &
  Partial<Pick<PrintJob, "id" | "createdAt" | "status" | "attempts">>;
export type PrintJobPatch = Partial<Omit<PrintJob, "id" | "type" | "payload" | "createdAt">>;

export const PRINT_JOBS_STORE_NAME = "printJobs";

let collectionPromise: Promise<IndexedCollection<PrintJob>> | undefined;
let hydrationPromise: Promise<void> | undefined;

const jobs = new Map<string, PrintJob>();
const listeners = new Set<() => void>();
const pendingWrites = new Set<Promise<void>>();
let snapshotCache: readonly PrintJob[] | undefined;
/** Guards hydration against overwriting jobs created while it was in flight. */
let localMutationCount = 0;
/** Strictly increasing clock so same-millisecond jobs keep their enqueue order. */
let lastCreatedAt = 0;

function nextCreatedAt(requested?: number): number {
  const value = Math.max(requested ?? Date.now(), lastCreatedAt + 1);
  lastCreatedAt = value;
  return value;
}

function collection(): Promise<IndexedCollection<PrintJob>> {
  if (!collectionPromise) {
    collectionPromise = (async () => {
      if (!offlineDb.isOpen()) await offlineDb.open();
      return dexieCollection<PrintJob>(
        offlineDb.table<PrintJob, string>(PRINT_JOBS_STORE_NAME),
      );
    })().catch((error: unknown) => {
      collectionPromise = undefined;
      throw error;
    });
  }
  return collectionPromise;
}

function trackWrite(operation: () => Promise<void>): void {
  const write = operation().catch((error: unknown) => {
    captureWebException(error, { operation: "print-queue-write" });
  });
  pendingWrites.add(write);
  void write.then(() => {
    pendingWrites.delete(write);
  });
}

/** Wait for fire-and-forget IndexedDB writes; mainly useful in tests. */
export function waitForPrintJobWrites(): Promise<void> {
  if (pendingWrites.size === 0) return Promise.resolve();
  return Promise.all(Array.from(pendingWrites)).then(() => undefined);
}

function invalidate(): void {
  snapshotCache = undefined;
  getPrintJobSnapshot();
  for (const listener of listeners) listener();
}

/** Stable array for `useSyncExternalStore`; changes identity only on updates. */
export function getPrintJobSnapshot(): readonly PrintJob[] {
  if (!snapshotCache) {
    snapshotCache = Array.from(jobs.values())
      .map((job) => ({ ...job }))
      .sort((a, b) => a.createdAt - b.createdAt);
  }
  return snapshotCache;
}

/** Subscribe to in-memory print-job state. Hydration is started once. */
export function subscribePrintJobs(listener: () => void): () => void {
  listeners.add(listener);
  void hydratePrintJobs().catch(() => undefined);
  return () => {
    listeners.delete(listener);
  };
}

/** Load persisted jobs into the synchronous cache. Safe to call repeatedly. */
export function hydratePrintJobs(refresh = false): Promise<void> {
  if (!hydrationPromise || refresh) {
    hydrationPromise = (async () => {
      const before = localMutationCount;
      const stored = await (await collection()).getAll();
      if (before !== localMutationCount) return;
      jobs.clear();
      lastCreatedAt = 0;
      for (const job of stored) {
        if (job && typeof job.id === "string" && typeof job.type === "string") {
          jobs.set(job.id, job);
          lastCreatedAt = Math.max(lastCreatedAt, job.createdAt || 0);
        }
      }
      invalidate();
    })().catch((error: unknown) => {
      hydrationPromise = undefined;
      captureWebException(error, { operation: "print-queue-hydration" });
      throw error;
    });
  }
  return hydrationPromise;
}

/** Create and persist a job before any print attempt is made. */
export function enqueuePrintJob(input: PrintJobInput): PrintJob {
  const now = nextCreatedAt(input.createdAt);
  const job: PrintJob = {
    id: input.id ?? createUuid(),
    type: input.type,
    payload: input.payload,
    status: input.status ?? "pending",
    attempts: input.attempts ?? 0,
    createdAt: now,
  };
  localMutationCount += 1;
  jobs.set(job.id, job);
  invalidate();
  trackWrite(async () => {
    await (await collection()).put(job);
  });
  return { ...job };
}

/** Durable read: flush pending writes and reload from IndexedDB. */
export async function listPrintJobs(): Promise<PrintJob[]> {
  await waitForPrintJobWrites();
  await hydratePrintJobs(true);
  return [...getPrintJobSnapshot()];
}

export function updatePrintJob(id: string, patch: PrintJobPatch): PrintJob | undefined {
  const current = jobs.get(id);
  if (!current) return undefined;
  const updated: PrintJob = { ...current, ...patch, id: current.id };
  localMutationCount += 1;
  jobs.set(id, updated);
  invalidate();
  trackWrite(async () => {
    await (await collection()).put(updated);
  });
  return { ...updated };
}

/** Re-arm a job. Reprinting a finished job records when that happened. */
export function retryPrintJob(id: string): PrintJob | undefined {
  const previous = jobs.get(id);
  return updatePrintJob(id, {
    status: "pending",
    lastError: undefined,
    ...(previous?.status === "printed" ? { reprintedAt: Date.now() } : {}),
  });
}

export function markPrintJobFailed(id: string, error: unknown): PrintJob | undefined {
  const current = jobs.get(id);
  const message = error instanceof Error ? error.message : String(error);
  captureWebException(error, { operation: "print" });
  return updatePrintJob(id, {
    status: "failed",
    lastError: message,
    attempts: (current?.attempts ?? 0) + 1,
  });
}

export async function clearCompletedPrintJobs(): Promise<number> {
  await waitForPrintJobWrites();
  await hydratePrintJobs();
  const completed = Array.from(jobs.values()).filter((job) => job.status === "printed");
  if (completed.length > 0) localMutationCount += 1;
  for (const job of completed) jobs.delete(job.id);
  invalidate();
  const store = await collection();
  for (const job of completed) await store.delete(job.id);
  return completed.length;
}

export async function clearAllPrintJobs(): Promise<void> {
  await waitForPrintJobWrites();
  localMutationCount += 1;
  jobs.clear();
  invalidate();
  await (await collection()).clear();
}

export async function closePrintJobDatabase(): Promise<void> {
  await waitForPrintJobWrites();
  const current = collectionPromise;
  collectionPromise = undefined;
  hydrationPromise = undefined;
  const resolved = await current?.catch(() => undefined);
  resolved?.close();
}

/** Test-only reset of the in-memory mirror; does not touch other outbox state. */
export function resetPrintQueueForTests(): void {
  localMutationCount += 1;
  jobs.clear();
  lastCreatedAt = 0;
  collectionPromise = undefined;
  hydrationPromise = undefined;
  snapshotCache = undefined;
  invalidate();
}
