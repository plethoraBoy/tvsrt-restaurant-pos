import { describe, expect, it, vi } from "vitest";
import {
  createWebAuthMirror,
  readWebAuthSnapshot,
  WEB_AUTH_KEYS,
  type WebAuthSnapshot
} from "../src/preload/auth-mirror";

function memoryStorage(entries: Record<string, string>) {
  return {
    getItem: (key: string) => entries[key] ?? null
  };
}

function bridge() {
  return {
    setTokens: vi.fn<(tokens: WebAuthSnapshot) => Promise<void>>().mockResolvedValue(undefined),
    clearTokens: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  };
}

describe("renderer auth mirror", () => {
  it("reads only the web app's localStorage token keys", () => {
    const storage = memoryStorage({
      [WEB_AUTH_KEYS.user]: JSON.stringify({ id: "u1" }),
      [WEB_AUTH_KEYS.accessToken]: "at-1",
      [WEB_AUTH_KEYS.refreshToken]: "rt-1"
    });
    expect(readWebAuthSnapshot(storage)).toEqual({ accessToken: "at-1", refreshToken: "rt-1" });
    expect(readWebAuthSnapshot(memoryStorage({ [WEB_AUTH_KEYS.accessToken]: "at-1" }))).toBeNull();
    expect(readWebAuthSnapshot(null)).toBeNull();
  });

  it("mirrors logins and token rotation without duplicate writes", async () => {
    const entries: Record<string, string> = {
      [WEB_AUTH_KEYS.accessToken]: "at-1",
      [WEB_AUTH_KEYS.refreshToken]: "rt-1"
    };
    const auth = bridge();
    const mirror = createWebAuthMirror(auth, { storage: () => memoryStorage(entries) });
    await mirror.sync();
    await mirror.sync();
    expect(auth.setTokens).toHaveBeenCalledTimes(1);
    expect(auth.setTokens).toHaveBeenCalledWith({ accessToken: "at-1", refreshToken: "rt-1" });

    entries[WEB_AUTH_KEYS.accessToken] = "at-2";
    entries[WEB_AUTH_KEYS.refreshToken] = "rt-2";
    await mirror.sync();
    expect(auth.setTokens).toHaveBeenLastCalledWith({ accessToken: "at-2", refreshToken: "rt-2" });
    expect(auth.setTokens).toHaveBeenCalledTimes(2);
  });

  it("does not clear desktop tokens before a renderer session is observed", async () => {
    const auth = bridge();
    const mirror = createWebAuthMirror(auth, {
      storage: () => memoryStorage({ [WEB_AUTH_KEYS.user]: JSON.stringify({ id: "u1" }) })
    });
    await mirror.sync();
    expect(auth.clearTokens).not.toHaveBeenCalled();
  });

  it("clears mirrored tokens when the web session ends", async () => {
    const entries: Record<string, string> = {
      [WEB_AUTH_KEYS.accessToken]: "at-1",
      [WEB_AUTH_KEYS.refreshToken]: "rt-1"
    };
    const auth = bridge();
    const mirror = createWebAuthMirror(auth, { storage: () => memoryStorage(entries) });
    await mirror.sync();
    delete entries[WEB_AUTH_KEYS.accessToken];
    delete entries[WEB_AUTH_KEYS.refreshToken];
    await mirror.sync();
    await mirror.sync();
    expect(auth.clearTokens).toHaveBeenCalledTimes(1);
  });

  it("does not treat a transient storage read failure as logout", async () => {
    const entries: Record<string, string> = {
      [WEB_AUTH_KEYS.accessToken]: "at-1",
      [WEB_AUTH_KEYS.refreshToken]: "rt-1"
    };
    let failReads = false;
    const storage = {
      getItem: (key: string) => {
        if (failReads) throw new Error("storage temporarily unavailable");
        return entries[key] ?? null;
      }
    };
    const auth = bridge();
    const mirror = createWebAuthMirror(auth, { storage: () => storage });

    await mirror.sync();
    expect(auth.setTokens).toHaveBeenCalledTimes(1);

    failReads = true;
    await mirror.sync();
    expect(auth.clearTokens).not.toHaveBeenCalled();

    failReads = false;
    await mirror.sync();
    expect(auth.setTokens).toHaveBeenCalledTimes(1);
    expect(auth.clearTokens).not.toHaveBeenCalled();
  });

  it("retries a failed IPC mirror write on the next sync", async () => {
    const entries: Record<string, string> = {
      [WEB_AUTH_KEYS.accessToken]: "at-1",
      [WEB_AUTH_KEYS.refreshToken]: "rt-1"
    };
    const auth = bridge();
    auth.setTokens.mockRejectedValueOnce(new Error("ipc unavailable"));
    const mirror = createWebAuthMirror(auth, { storage: () => memoryStorage(entries) });
    await mirror.sync();
    expect(auth.setTokens).toHaveBeenCalledTimes(1);
    await mirror.sync();
    expect(auth.setTokens).toHaveBeenCalledTimes(2);
  });
});
