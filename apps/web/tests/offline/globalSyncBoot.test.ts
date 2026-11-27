import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSyncEngine } from "../../src/lib/offlineQueue";

describe("global sync boot", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("providers lease the shared engine at app boot", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/components/providers/Providers.tsx"),
      "utf8",
    );
    expect(source).toContain("getWebSyncEngine().start()");
    // SyncStatus must keep leasing the very same shared engine.
    const syncStatus = readFileSync(
      resolve(process.cwd(), "src/components/common/SyncStatus.tsx"),
      "utf8",
    );
    expect(syncStatus).toContain("getWebSyncEngine()");
    expect(syncStatus).toContain("engine.start(");
  });

  it("leases one timer and one set of browser handlers across callers", () => {
    const add = vi.spyOn(window, "addEventListener");
    const documentAdd = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const documentRemove = vi.spyOn(document, "removeEventListener");
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
    const clearIntervalSpy = vi.spyOn(globalThis, "clearInterval");
    const engine = createSyncEngine({ transport: async () => ({}) });

    const releaseProvider = engine.start();
    expect(vi.getTimerCount()).toBe(1);
    const releaseSettings = engine.start({ intervalMs: 5_000 });
    expect(vi.getTimerCount()).toBe(1);
    expect(setIntervalSpy).toHaveBeenCalledTimes(1);
    expect(add.mock.calls.filter(([type]) => type === "online")).toHaveLength(1);
    expect(
      documentAdd.mock.calls.filter(([type]) => type === "visibilitychange"),
    ).toHaveLength(1);

    releaseSettings();
    expect(vi.getTimerCount()).toBe(1);
    expect(clearIntervalSpy).not.toHaveBeenCalled();
    releaseSettings();
    expect(vi.getTimerCount()).toBe(1);

    releaseProvider();
    expect(vi.getTimerCount()).toBe(0);
    expect(clearIntervalSpy).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls.filter(([type]) => type === "online")).toHaveLength(1);
    expect(
      documentRemove.mock.calls.filter(([type]) => type === "visibilitychange"),
    ).toHaveLength(1);

    // A later start (e.g. re-login) reattaches exactly once.
    const releaseAgain = engine.start();
    expect(vi.getTimerCount()).toBe(1);
    expect(setIntervalSpy).toHaveBeenCalledTimes(2);
    expect(add.mock.calls.filter(([type]) => type === "online")).toHaveLength(2);
    expect(
      documentAdd.mock.calls.filter(([type]) => type === "visibilitychange"),
    ).toHaveLength(2);
    releaseAgain();
    expect(vi.getTimerCount()).toBe(0);
  });
});
