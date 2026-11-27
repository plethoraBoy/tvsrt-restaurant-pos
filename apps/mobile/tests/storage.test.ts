import { beforeEach, describe, expect, it, vi } from "vitest";

const kv = vi.hoisted(() => ({
  getItem: vi.fn<() => Promise<string | null>>(),
  setItem: vi.fn<(key: string, value: string) => Promise<void>>(),
  removeItem: vi.fn<(key: string) => Promise<void>>()
}));

vi.mock("expo-sqlite/kv-store", () => ({ default: kv }));

import { readText, writeText } from "@/lib/storage.native";
import { getLastStorageFailure, resetStorageFailures, subscribeStorageFailures } from "@/lib/storageErrors";

describe("native storage failures", () => {
  beforeEach(() => {
    resetStorageFailures();
    kv.getItem.mockReset();
    kv.setItem.mockReset();
    kv.removeItem.mockReset();
  });

  it("reports a failed write without throwing so offline state is preserved", async () => {
    kv.setItem.mockRejectedValueOnce(new Error("sqlite locked"));
    const seen: string[] = [];
    const unsubscribe = subscribeStorageFailures((failure) => seen.push(failure.message));

    await expect(writeText("pos.offline-queue.v1", "[]")).resolves.toBeUndefined();

    expect(getLastStorageFailure()?.operation).toBe("write");
    expect(getLastStorageFailure()?.message).toBe("sqlite locked");
    expect(seen).toEqual(["sqlite locked"]);
    unsubscribe();
  });

  it("reports a failed read and returns the safe fallback", async () => {
    kv.getItem.mockRejectedValueOnce(new Error("database closed"));
    await expect(readText("pos.auth.v1")).resolves.toBeNull();
    expect(getLastStorageFailure()?.operation).toBe("read");
    expect(getLastStorageFailure()?.message).toBe("database closed");
  });
});
