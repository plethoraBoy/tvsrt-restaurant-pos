import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const captureWebException = vi.hoisted(() => vi.fn());
vi.mock("@/lib/monitoring", () => ({ captureWebException }));

import { offlineDb } from "../../src/lib/offline/db";
import {
  clearAllPrintJobs,
  clearCompletedPrintJobs,
  closePrintJobDatabase,
  enqueuePrintJob,
  getPrintJobSnapshot,
  hydratePrintJobs,
  listPrintJobs,
  markPrintJobFailed,
  resetPrintQueueForTests,
  retryPrintJob,
  subscribePrintJobs,
  updatePrintJob,
} from "../../src/lib/pos/printQueue";

async function freshStore(): Promise<void> {
  await closePrintJobDatabase();
  resetPrintQueueForTests();
  await offlineDb.open();
  await clearAllPrintJobs();
  resetPrintQueueForTests();
}

describe("durable print queue", () => {
  beforeEach(async () => {
    captureWebException.mockClear();
    await freshStore();
  });

  afterEach(async () => {
    await closePrintJobDatabase();
  });

  it("persists jobs across cache resets and updates", async () => {
    const job = enqueuePrintJob({
      type: "KOT",
      payload: { text: "1 x Dosa", title: "KOT ORD-1" },
      createdAt: 1000,
    });
    expect(job).toMatchObject({
      type: "KOT",
      status: "pending",
      attempts: 0,
      createdAt: 1000,
    });
    updatePrintJob(job.id, { status: "printed" });

    expect(await listPrintJobs()).toMatchObject([{ id: job.id, status: "printed" }]);

    resetPrintQueueForTests();
    expect(await listPrintJobs()).toMatchObject([
      { id: job.id, type: "KOT", status: "printed", payload: { text: "1 x Dosa" } },
    ]);
  });

  it("keeps attempts on retry and records failures with telemetry", async () => {
    const job = enqueuePrintJob({ type: "RECEIPT", payload: { title: "receipt" } });
    const failed = markPrintJobFailed(job.id, new Error("printer offline"));
    expect(failed).toMatchObject({ status: "failed", attempts: 1, lastError: "printer offline" });
    expect(captureWebException).toHaveBeenCalledWith(expect.any(Error), {
      operation: "print",
    });

    const retried = retryPrintJob(job.id);
    expect(retried).toMatchObject({ status: "pending", attempts: 1 });
    expect(retried?.lastError).toBeUndefined();

    updatePrintJob(job.id, { status: "printed" });
    const reprinted = retryPrintJob(job.id);
    expect(reprinted?.status).toBe("pending");
    expect(reprinted?.reprintedAt).toBeTypeOf("number");

    expect(await listPrintJobs()).toHaveLength(1);
  });

  it("clears only completed jobs and notifies subscribers", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribePrintJobs(listener);
    await hydratePrintJobs();
    listener.mockClear();

    const done = enqueuePrintJob({ type: "KOT", payload: {} });
    const failed = enqueuePrintJob({ type: "RECEIPT", payload: {} });
    const pending = enqueuePrintJob({ type: "KOT", payload: {} });
    expect(listener).toHaveBeenCalled();
    unsubscribe();

    updatePrintJob(done.id, { status: "printed" });
    markPrintJobFailed(failed.id, "paper jam");
    expect(await clearCompletedPrintJobs()).toBe(1);
    expect((await listPrintJobs()).map((job) => job.id)).toEqual([
      failed.id,
      pending.id,
    ]);

    await clearAllPrintJobs();
    expect(getPrintJobSnapshot()).toEqual([]);
  });
});
