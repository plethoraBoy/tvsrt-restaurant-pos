import type { BackendOrderBody } from "@restaurant-pos/pos-core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearQueue,
  closeQueueDatabase,
  enqueueEntry,
  getQueueEntry,
  hydrateQueue,
  resetQueueStoreForTests,
  retryDelayMs,
  resolveQueueConflict,
  SyncBatchError,
  updateEntry,
  waitForQueueWrites,
  createSyncEngine,
} from "../../src/lib/offlineQueue";
import type { SyncRequest } from "../../src/lib/offlineQueue";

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

describe("sync backoff and retry", () => {
  beforeEach(freshQueue);

  it("uses 1s..60s exponential backoff", () => {
    expect([1, 2, 3, 4, 5, 6, 9].map((attempt) => retryDelayMs(attempt))).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 60_000,
    ]);
  });

  it("retries with the same idempotency key and stops after five attempts", async () => {
    let now = 1_000_000;
    const keys: string[] = [];
    const engine = createSyncEngine({
      now: () => now,
      transport: async (request: SyncRequest) => {
        keys.push(request.idempotencyKey);
        throw new Error("offline");
      },
    });
    const entry = enqueueEntry({ body: orderBody(), idempotencyKey: "stable-key" });
    await waitForQueueWrites();

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const report = await engine.sync();
      expect(report.failed).toBe(1);
      const persisted = getQueueEntry(entry.id);
      expect(persisted?.attempts).toBe(attempt);
      if (attempt < 5) {
        expect(persisted?.status).toBe("pending");
        expect(persisted?.nextAttemptAt).toBe(now + retryDelayMs(attempt));
        now = persisted?.nextAttemptAt ?? now;
      } else {
        expect(persisted?.status).toBe("failed");
        expect(persisted?.nextAttemptAt).toBeUndefined();
      }
    }

    expect(keys).toEqual(Array(5).fill("stable-key"));
    expect(await engine.sync()).toMatchObject({ processed: 0, failed: 0 });
  });

  it("does not silently swallow failures when throwOnFailure is set", async () => {
    const engine = createSyncEngine({
      throwOnFailure: true,
      transport: async () => {
        throw new Error("network down");
      },
    });
    const entry = enqueueEntry({ body: orderBody(), idempotencyKey: "throw-key" });
    await waitForQueueWrites();

    await expect(engine.sync()).rejects.toBeInstanceOf(SyncBatchError);
    expect(getQueueEntry(entry.id)).toMatchObject({
      status: "pending",
      lastError: "network down",
      attempts: 1,
    });
  });
});

describe("conflict rules", () => {
  beforeEach(freshQueue);

  it("honors explicit rules and keeps equal MANUAL versions unresolved", () => {
    const local = { version: 4, updatedAt: 100 };
    const remote = { version: 4, updatedAt: 200 };
    expect(resolveQueueConflict(local, remote, "MANUAL")).toMatchObject({
      action: "MANUAL",
      version: 4,
    });
    expect(resolveQueueConflict(local, remote, "SERVER_WINS")).toMatchObject({
      action: "USE_REMOTE",
      version: 4,
    });
    expect(resolveQueueConflict(local, remote, "LOCAL_WINS")).toMatchObject({
      action: "USE_LOCAL",
      version: 5,
    });
    expect(resolveQueueConflict({ version: 2 }, remote, "MANUAL")).toMatchObject({
      action: "USE_REMOTE",
      version: 4,
    });
  });

  it("stores conflicts and applies manual resolution", async () => {
    const now = 2_000_000;
    const conflict = true;
    const engine = createSyncEngine({
      now: () => now,
      transport: async () => {
        if (conflict) {
          throw { status: 409, remoteVersion: 9, message: "version mismatch" };
        }
        return { version: 9 };
      },
    });
    const entry = enqueueEntry({ body: orderBody(), idempotencyKey: "conflict-key" });
    updateEntry(entry.id, { version: 9 });
    await waitForQueueWrites();

    const conflictReport = await engine.sync();
    expect(conflictReport.conflicts).toBe(1);
    expect(getQueueEntry(entry.id)).toMatchObject({
      status: "conflict",
      version: 9,
      conflict: { localVersion: 9, remoteVersion: 9, action: "MANUAL" },
    });

    const serverResult = await engine.resolveConflict(entry.id, "SERVER_WINS");
    expect(serverResult.status).toBe("synced");
    expect(getQueueEntry(entry.id)).toMatchObject({ status: "synced", version: 9 });
  });

  it("retries local-wins conflicts with the original key and a bumped version", async () => {
    const now = 3_000_000;
    let conflict = true;
    const keys: string[] = [];
    const engine = createSyncEngine({
      now: () => now,
      transport: async (request: SyncRequest) => {
        keys.push(request.idempotencyKey);
        if (conflict) throw { status: 409, remoteVersion: 9 };
        return { version: 9 };
      },
    });
    const entry = enqueueEntry({ body: orderBody(), idempotencyKey: "local-wins-key" });
    updateEntry(entry.id, { version: 9 });
    await waitForQueueWrites();

    await engine.sync();
    const result = await engine.resolveConflict(entry.id, "LOCAL_WINS");
    expect(result.status).toBe("pending");
    expect(getQueueEntry(entry.id)).toMatchObject({
      status: "pending",
      version: 10,
      nextAttemptAt: now,
    });

    conflict = false;
    const retryReport = await engine.sync();
    expect(retryReport.succeeded).toBe(1);
    expect(keys).toEqual(["local-wins-key", "local-wins-key"]);
    expect(getQueueEntry(entry.id)).toMatchObject({ status: "synced", version: 10 });
  });
});
