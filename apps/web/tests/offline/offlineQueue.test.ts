import type { BackendOrderBody } from "@restaurant-pos/pos-core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearQueue,
  closeQueueDatabase,
  enqueue,
  getQueue,
  getQueueSnapshot,
  hydrateQueue,
  LEGACY_QUEUE_KEY,
  resetQueueStoreForTests,
  waitForQueueWrites,
} from "../../src/lib/offlineQueue";

function orderBody(notes: string): BackendOrderBody {
  return {
    branchId: "branch-1",
    type: "DINE_IN",
    discount: 0,
    serviceCharge: 0,
    deliveryCharge: 0,
    items: [],
    notes,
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
}

describe("durable offline queue", () => {
  beforeEach(freshQueue);

  it("persists entries in IndexedDB and reuses idempotency keys", async () => {
    await hydrateQueue();
    enqueue({ body: orderBody("first"), idempotencyKey: "key-1" });
    enqueue({ body: orderBody("duplicate"), idempotencyKey: "key-1" });

    expect(getQueue()).toHaveLength(1);
    expect(getQueue()[0]?.idempotencyKey).toBe("key-1");
    await waitForQueueWrites();

    await closeQueueDatabase();
    resetQueueStoreForTests();
    await hydrateQueue();

    const reloaded = getQueue();
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0]?.idempotencyKey).toBe("key-1");
    expect((reloaded[0]?.body as BackendOrderBody).notes).toBe("first");
    expect(localStorage.getItem(LEGACY_QUEUE_KEY)).toBeNull();
    expect(getQueueSnapshot().pending).toBe(1);
  });

  it("migrates legacy localStorage entries once", async () => {
    localStorage.setItem(
      LEGACY_QUEUE_KEY,
      JSON.stringify([{ body: orderBody("legacy"), idempotencyKey: "legacy-1", queuedAt: 123 }]),
    );

    await hydrateQueue();
    expect(getQueue().map((entry) => entry.idempotencyKey)).toEqual(["legacy-1"]);
    expect(localStorage.getItem(LEGACY_QUEUE_KEY)).toBeNull();

    await closeQueueDatabase();
    resetQueueStoreForTests();
    await hydrateQueue();
    expect(getQueue().map((entry) => entry.idempotencyKey)).toEqual(["legacy-1"]);
  });

  it("clears persisted history", async () => {
    await hydrateQueue();
    enqueue({ body: orderBody("clear-me"), idempotencyKey: "clear-1" });
    await waitForQueueWrites();
    clearQueue();
    await waitForQueueWrites();

    await closeQueueDatabase();
    resetQueueStoreForTests();
    await hydrateQueue();
    expect(getQueue()).toHaveLength(0);
    expect(getQueueSnapshot().status).toBe("synced");
  });
});
