import type { BackendOrderBody } from "@restaurant-pos/pos-core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  classifyIdempotencyConflict,
  clearQueue,
  closeQueueDatabase,
  createSyncEngine,
  enqueueEntry,
  getQueueEntry,
  hydrateQueue,
  parseConflictError,
  resetQueueStoreForTests,
  waitForQueueWrites,
} from "../../src/lib/offlineQueue";

function orderBody(): BackendOrderBody {
  return {
    branchId: "branch-1",
    type: "DINE_IN",
    discount: 0,
    serviceCharge: 0,
    deliveryCharge: 0,
    items: [],
  };
}

async function freshQueue(): Promise<void> {
  await closeQueueDatabase();
  localStorage.clear();
  resetQueueStoreForTests();
  clearQueue();
  await waitForQueueWrites();
  await closeQueueDatabase();
  resetQueueStoreForTests();
  await hydrateQueue();
}

describe("conflict classifier", () => {
  beforeEach(freshQueue);

  it("separates backend idempotency 409s from version conflicts", () => {
    const inProgress = { status: 409, message: "Idempotency-Key request is still in progress" };
    const previousFailure = {
      response: { status: 409, message: "Idempotency-Key request previously failed; retry with a new key" },
    };
    expect(classifyIdempotencyConflict(inProgress)).toBe("in-progress");
    expect(classifyIdempotencyConflict(previousFailure)).toBe("previous-failure");
    expect(parseConflictError(inProgress)).toBeNull();
    expect(parseConflictError(previousFailure)).toBeNull();

    const versionConflict = { status: 409, remoteVersion: 8, message: "version mismatch" };
    expect(classifyIdempotencyConflict(versionConflict)).toBeNull();
    expect(parseConflictError(versionConflict)).toMatchObject({ remoteVersion: 8 });
  });

  it("retries an in-progress idempotency key instead of raising a manual conflict", async () => {
    let calls = 0;
    const engine = createSyncEngine({
      transport: async () => {
        calls += 1;
        throw { status: 409, message: "Idempotency-Key request is still in progress" };
      },
    });
    const entry = enqueueEntry({ body: orderBody(), idempotencyKey: "in-progress-key" });
    await waitForQueueWrites();

    const report = await engine.sync();
    expect(report.conflicts).toBe(0);
    expect(report.failed).toBe(1);
    expect(calls).toBe(1);
    expect(getQueueEntry(entry.id)).toMatchObject({ status: "pending", attempts: 1 });
    expect(getQueueEntry(entry.id)?.nextAttemptAt).toBeTypeOf("number");
  });

  it("treats a previously failed key as terminal without further transport calls", async () => {
    let calls = 0;
    const engine = createSyncEngine({
      transport: async () => {
        calls += 1;
        throw {
          status: 409,
          message: "Idempotency-Key request previously failed; retry with a new key",
        };
      },
    });
    const entry = enqueueEntry({ body: orderBody(), idempotencyKey: "failed-key" });
    await waitForQueueWrites();

    await engine.sync();
    expect(getQueueEntry(entry.id)).toMatchObject({ status: "failed", attempts: 1 });
    expect(getQueueEntry(entry.id)?.nextAttemptAt).toBeUndefined();
    expect(getQueueEntry(entry.id)?.conflict).toBeUndefined();

    await engine.sync();
    expect(calls).toBe(1);
  });
});
