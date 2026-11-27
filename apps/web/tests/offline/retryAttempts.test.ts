import type { BackendOrderBody } from "@restaurant-pos/pos-core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearQueue,
  closeQueueDatabase,
  createSyncEngine,
  enqueueEntry,
  getQueueEntry,
  hydrateQueue,
  resetQueueStoreForTests,
  retryQueueEntry,
  updateEntry,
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

describe("retryQueueEntry", () => {
  beforeEach(freshQueue);

  it("re-arms an entry without resetting its attempt budget", () => {
    const entry = enqueueEntry({ body: orderBody(), idempotencyKey: "retry-key" });
    updateEntry(entry.id, {
      status: "failed",
      attempts: 3,
      lastError: "network down",
      nextAttemptAt: 123,
      conflict: {
        localVersion: 1,
        remoteVersion: 2,
        resolution: "MANUAL",
        action: "MANUAL",
        detectedAt: 1,
      },
    });

    const retried = retryQueueEntry(entry.id);
    expect(retried).toMatchObject({ status: "pending", attempts: 3 });
    expect(retried?.lastError).toBeUndefined();
    expect(retried?.nextAttemptAt).toBeUndefined();
    expect(retried?.conflict).toBeUndefined();
  });

  it("cannot bypass maxAttempts through a manual retry", async () => {
    let calls = 0;
    const engine = createSyncEngine({
      maxAttempts: 2,
      transport: async () => {
        calls += 1;
        throw new Error("offline");
      },
    });
    const entry = enqueueEntry({ body: orderBody(), idempotencyKey: "budget-key" });
    await waitForQueueWrites();

    await engine.sync();
    await engine.sync({ force: true });
    expect(calls).toBe(2);
    expect(getQueueEntry(entry.id)?.status).toBe("failed");

    retryQueueEntry(entry.id);
    await engine.sync({ force: true });
    expect(calls).toBe(2);
    expect(getQueueEntry(entry.id)?.status).toBe("failed");
    expect(getQueueEntry(entry.id)?.lastError).toContain("Maximum sync attempts");
  });
});
