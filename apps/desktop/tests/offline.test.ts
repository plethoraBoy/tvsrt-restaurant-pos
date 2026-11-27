import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OfflineQueue, retryDelayMs } from "../src/offline/queue";
import type { QueueOperationRequest, SerializedOfflineOperation } from "../src/shared/contract";
import { LocalStore } from "../src/storage/local-store";

const keyOne = "11111111-1111-4111-8111-111111111111";
const keyTwo = "22222222-2222-4222-8222-222222222222";

function payment(key: string): QueueOperationRequest {
  return {
    type: "RECORD_PAYMENT",
    payload: { orderId: "order-1", method: "CASH", amountMinor: 100, idempotencyKey: key }
  };
}

function makeQueue(): OfflineQueue {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pos-desktop-test-"));
  return new OfflineQueue(new LocalStore(path.join(directory, "store.json")));
}

describe("offline queue", () => {
  it("deduplicates by idempotency key", () => {
    const queue = makeQueue();
    queue.enqueue(payment(keyOne));
    queue.enqueue(payment(keyOne));
    expect(queue.list()).toHaveLength(1);
  });

  it("applies shared backoff and fails after the maximum attempts", () => {
    const queue = makeQueue();
    const operation: SerializedOfflineOperation = queue.enqueue(payment(keyTwo));
    expect(retryDelayMs(1)).toBe(1000);
    expect(retryDelayMs(5)).toBe(16000);

    for (let attempt = 0; attempt < 5; attempt += 1) queue.markFailed(operation.id, "offline");
    expect(queue.getSyncStatus(false).status).toBe("FAILED");

    queue.retry(operation.id);
    expect(queue.getSyncStatus(false).status).toBe("PENDING");
    expect(queue.list()[0]?.attempts).toBe(0);
  });

  it("recovers operations left SYNCING by a previous process", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pos-desktop-test-"));
    const file = path.join(directory, "store.json");
    const first = new OfflineQueue(new LocalStore(file));
    const operation = first.enqueue(payment(keyOne));
    first.markSyncing(operation.id);

    const restarted = new OfflineQueue(new LocalStore(file));
    expect(restarted.list()[0]?.status).toBe("PENDING");
    expect(restarted.getSyncStatus(false).status).toBe("PENDING");
  });
});
