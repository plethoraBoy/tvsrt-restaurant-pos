import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LocalStore } from "../src/storage/local-store";
import { SqliteStore } from "../src/storage/sqlite-store";

const created: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyview-sqlite-test-"));
  created.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of created.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("SqliteStore", () => {
  it("persists cache and queued operations across reopen", () => {
    const dir = tempDir();
    const file = path.join(dir, "pos.sqlite");
    const first = new SqliteStore(file);
    first.update((data) => {
      data.cache.menu = [{ id: "m1" }];
      data.queue.push({
        id: "op-1",
        idempotencyKey: "11111111-1111-4111-8111-111111111111",
        type: "CREATE_ORDER",
        payload: { idempotencyKey: "11111111-1111-4111-8111-111111111111" },
        status: "PENDING",
        attempts: 0,
        createdAt: new Date().toISOString(),
      } as (typeof data.queue)[number]);
    });
    first.close();

    const reopened = new SqliteStore(file);
    const snapshot = reopened.getSnapshot();
    expect(snapshot.cache.menu).toEqual([{ id: "m1" }]);
    expect(snapshot.queue).toHaveLength(1);
    expect(snapshot.queue[0]?.id).toBe("op-1");
    reopened.close();
  });

  it("migrates the legacy JSON store once", () => {
    const dir = tempDir();
    const legacyPath = path.join(dir, "pos-desktop.json");
    const legacy = new LocalStore(legacyPath);
    legacy.update((data) => {
      data.cache.categories = [{ id: "c1" }];
    });

    const migrated = new SqliteStore(path.join(dir, "pos.sqlite"), legacyPath);
    expect(migrated.getSnapshot().cache.categories).toEqual([{ id: "c1" }]);
    migrated.close();
  });
});
