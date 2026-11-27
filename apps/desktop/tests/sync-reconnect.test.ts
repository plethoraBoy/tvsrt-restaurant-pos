import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineQueue } from "../src/offline/queue";
import { SyncService } from "../src/offline/sync";
import type { QueueOperationRequest, SyncStatusView } from "../src/shared/contract";
import { LocalStore } from "../src/storage/local-store";

const key = "33333333-3333-4333-8333-333333333333";

function payment(): QueueOperationRequest {
  return {
    type: "RECORD_PAYMENT",
    payload: { orderId: "order-1", method: "CASH", amountMinor: 100, idempotencyKey: key }
  };
}

function makeQueue(): OfflineQueue {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pos-sync-test-"));
  return new OfflineQueue(new LocalStore(path.join(directory, "store.json")));
}

function okResult() {
  return { status: 200, ok: true, data: {} };
}

interface Harness {
  sync: SyncService;
  queue: OfflineQueue;
  listeners: Map<string, () => void>;
  apiMock: ReturnType<typeof vi.fn>;
  statuses: SyncStatusView[];
  goOnline(): void;
}

function makeHarness(): Harness {
  const listeners = new Map<string, () => void>();
  vi.stubGlobal("addEventListener", (type: string, listener: () => void) => {
    listeners.set(type, listener);
  });
  vi.stubGlobal("removeEventListener", (type: string, listener: () => void) => {
    if (listeners.get(type) === listener) listeners.delete(type);
  });
  const apiMock = vi.fn(async () => okResult());

  let online = false;
  const queue = makeQueue();
  const statuses: SyncStatusView[] = [];
  const sync = new SyncService({
    queue,
    api: { request: apiMock },
    locale: "en",
    intervalMs: 60_000,
    isOnline: () => online,
    onStatus: (status) => statuses.push(status)
  });
  return {
    sync,
    queue,
    listeners,
    apiMock,
    statuses,
    goOnline: () => {
      online = true;
    }
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("offline reconnect", () => {
  it("flushes immediately on reconnect but not on offline, keeping the poll as backup", async () => {
    const { sync, queue, listeners, apiMock, statuses, goOnline } = makeHarness();
    queue.enqueue(payment());
    sync.start();

    listeners.get("offline")?.();
    expect(apiMock).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.online).toBe(false);

    goOnline();
    listeners.get("online")?.();
    await vi.waitFor(() => expect(queue.list()).toHaveLength(0));

    expect(apiMock).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)?.online).toBe(true);
    sync.stop();
    expect(listeners.size).toBe(0);
  });

  it("preserves idempotency and backoff when reconnect flush fails", async () => {
    const { sync, queue, listeners, apiMock, goOnline } = makeHarness();
    queue.enqueue(payment());
    queue.enqueue(payment());
    expect(queue.list()).toHaveLength(1);

    apiMock.mockResolvedValueOnce({
      status: 500,
      ok: false,
      error: { status: 500, code: "HTTP_500", message: "unavailable" },
    });
    goOnline();
    sync.start();
    listeners.get("online")?.();
    await vi.waitFor(() => expect(queue.list()[0]?.attempts).toBe(1));

    const operation = queue.list()[0];
    expect(operation?.attempts).toBe(1);
    expect(operation?.status).toBe("PENDING");
    expect(operation?.nextAttemptAt).toBeTruthy();

    // A second reconnect inside the backoff window must not hammer the API.
    listeners.get("online")?.();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(apiMock).toHaveBeenCalledTimes(1);
    sync.stop();
  });
});
