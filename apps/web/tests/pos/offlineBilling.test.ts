import { beforeEach, describe, expect, it, vi } from "vitest";

const apiPost = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", () => ({ default: { post: apiPost } }));

import {
  clearQueue,
  closeQueueDatabase,
  getQueue,
  getQueueEntry,
  getWebSyncEngine,
  hydrateQueue,
  resetQueueStoreForTests,
  resetWebSyncEngineForTests,
  waitForQueueWrites,
} from "../../src/lib/offlineQueue";
import {
  localReceiptReference,
  queueOfflinePayment,
} from "../../src/lib/pos/offlineBilling";

async function freshQueue(): Promise<void> {
  await closeQueueDatabase();
  localStorage.clear();
  resetWebSyncEngineForTests();
  resetQueueStoreForTests();
  clearQueue();
  await waitForQueueWrites();
  await closeQueueDatabase();
  resetQueueStoreForTests();
  await hydrateQueue();
}

describe("offline billing outbox", () => {
  beforeEach(async () => {
    apiPost.mockReset();
    await freshQueue();
  });

  it("queues a payment with a stable key and provisional receipt reference", async () => {
    const queued = queueOfflinePayment({
      orderId: "order-1",
      method: "UPI",
      amountMinor: 12_550,
    });
    expect(queued.isNew).toBe(true);
    expect(queued.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/i);
    expect(queued.receiptReference).toBe(localReceiptReference(queued.idempotencyKey));

    const entry = getQueueEntry(queued.entry.id);
    expect(entry).toMatchObject({
      operation: "RECORD_PAYMENT",
      status: "pending",
      localReceiptReference: queued.receiptReference,
      body: { orderId: "order-1", method: "UPI", amount: 125.5 },
    });

    const replay = queueOfflinePayment({
      orderId: "order-1",
      method: "UPI",
      amountMinor: 12_550,
      idempotencyKey: queued.idempotencyKey,
    });
    expect(replay.isNew).toBe(false);
    expect(replay.idempotencyKey).toBe(queued.idempotencyKey);
    expect(replay.receiptReference).toBe(queued.receiptReference);
    expect(getQueue()).toHaveLength(1);
    await waitForQueueWrites();
  });

  it("replays RECORD_PAYMENT through POST /payments with the same key", async () => {
    const queued = queueOfflinePayment({
      orderId: "order-2",
      method: "CASH",
      amountMinor: 5000,
    });
    await waitForQueueWrites();
    apiPost.mockResolvedValue({ data: { id: "payment-1" } });

    const report = await getWebSyncEngine().sync({ force: true });
    expect(report.succeeded).toBe(1);
    expect(apiPost).toHaveBeenCalledWith(
      "/payments",
      expect.objectContaining({ orderId: "order-2", amount: 50 }),
      { headers: { "Idempotency-Key": queued.idempotencyKey } },
    );
    expect(getQueueEntry(queued.entry.id)?.status).toBe("synced");
  });
});
