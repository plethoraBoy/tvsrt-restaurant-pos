import fs from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { LocalStore } from "../src/storage/local-store";
import { SecureStore } from "../src/storage/secure-store";
import { getLastStorageFailure, resetStorageFailures } from "../src/storage/storage-errors";

const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: (value: string) => Buffer.from(value),
  decryptString: (value: Buffer) => value.toString()
};

describe("storage failure reporting", () => {
  beforeEach(() => resetStorageFailures());

  it("keeps in-memory offline state and reports a failed local write", () => {
    const fileSystem = {
      existsSync: () => false,
      mkdirSync: () => undefined,
      writeFileSync: () => {
        throw new Error("disk full");
      }
    } as unknown as typeof fs;
    const store = new LocalStore("C:/pos/state.json", fileSystem);

    store.update((data) => {
      data.queue.push({
        id: "op-1",
        idempotencyKey: "key-1",
        type: "STOCK_ADJUSTMENT",
        payload: {},
        createdAt: "2026-01-01T00:00:00.000Z",
        attempts: 0,
        status: "PENDING"
      });
    });

    expect(store.getSnapshot().queue).toHaveLength(1);
    expect(getLastStorageFailure()?.scope).toBe("local");
    expect(getLastStorageFailure()?.message).toBe("disk full");
  });

  it("reports a failed secure-token delete instead of pretending it succeeded", () => {
    const fileSystem = {
      existsSync: () => true,
      unlinkSync: () => {
        throw new Error("access denied");
      }
    } as unknown as typeof fs;
    const store = new SecureStore("C:/pos/secrets.bin", safeStorage, fileSystem);

    expect(store.clear()).toBe(false);
    expect(getLastStorageFailure()?.scope).toBe("secure");
    expect(getLastStorageFailure()?.message).toBe("access denied");
  });
});
