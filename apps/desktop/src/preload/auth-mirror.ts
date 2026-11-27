import type { DesktopApi } from "../shared/renderer-api";

/**
 * The renderer is the Next.js web app, which owns the session in localStorage
 * under the `user`, `accessToken` and `refreshToken` keys. The main process
 * needs the same tokens for background sync of offline operations, so mirror
 * only those renderer-owned values into the existing encrypted token store.
 */
export const WEB_AUTH_KEYS = {
  user: "user",
  accessToken: "accessToken",
  refreshToken: "refreshToken"
} as const;

export interface WebAuthSnapshot {
  accessToken: string;
  refreshToken: string;
}

export interface WebAuthMirrorOptions {
  /** Injected in tests; the renderer's localStorage is the production source. */
  storage?: () => Pick<Storage, "getItem"> | null;
  intervalMs?: number;
}

export interface WebAuthMirror {
  sync(): Promise<void>;
  dispose(): void;
}

type AuthBridge = Pick<DesktopApi["auth"], "setTokens" | "clearTokens">;

function rendererStorage(): Pick<Storage, "getItem"> | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

interface WebAuthSnapshotResult {
  snapshot: WebAuthSnapshot | null;
  error?: unknown;
}

function readWebAuthSnapshotResult(storage: Pick<Storage, "getItem"> | null): WebAuthSnapshotResult {
  if (!storage) return { snapshot: null };
  try {
    const accessToken = storage.getItem(WEB_AUTH_KEYS.accessToken);
    const refreshToken = storage.getItem(WEB_AUTH_KEYS.refreshToken);
    if (!accessToken || !refreshToken) return { snapshot: null };
    return { snapshot: { accessToken, refreshToken } };
  } catch (error) {
    return { snapshot: null, error };
  }
}

export function readWebAuthSnapshot(storage: Pick<Storage, "getItem"> | null): WebAuthSnapshot | null {
  return readWebAuthSnapshotResult(storage).snapshot;
}

export function sameWebAuthTokens(a: WebAuthSnapshot | null, b: WebAuthSnapshot | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.accessToken === b.accessToken && a.refreshToken === b.refreshToken;
}

/**
 * Polls the renderer-owned session instead of patching Storage.prototype:
 * preload runs in an isolated world, so a prototype patch would not observe
 * the web app's writes. Failures leave the last mirrored value untouched so
 * the next tick retries, and an initial empty localStorage never clears a
 * previously stored desktop session.
 */
export function createWebAuthMirror(auth: AuthBridge, options: WebAuthMirrorOptions = {}): WebAuthMirror {
  const getStorage = options.storage ?? rendererStorage;
  let mirrored: WebAuthSnapshot | null = null;
  let hasMirroredSession = false;
  let inFlight: Promise<void> | null = null;
  let disposed = false;

  const run = async (): Promise<void> => {
    const { snapshot, error } = readWebAuthSnapshotResult(getStorage());
    // A transient storage read failure is not a logout; leave the mirrored
    // tokens alone and let the next poll retry.
    if (error) throw error;
    if (sameWebAuthTokens(snapshot, mirrored)) return;
    if (snapshot) {
      await auth.setTokens(snapshot);
      mirrored = snapshot;
      hasMirroredSession = true;
      return;
    }
    if (!hasMirroredSession) return;
    await auth.clearTokens();
    mirrored = null;
    hasMirroredSession = false;
  };

  return {
    sync(): Promise<void> {
      if (disposed) return Promise.resolve();
      if (inFlight) return inFlight;
      const task = run()
        .catch(() => undefined)
        .finally(() => {
          inFlight = null;
        });
      inFlight = task;
      return task;
    },
    dispose(): void {
      disposed = true;
    }
  };
}

export function startWebAuthMirror(auth: AuthBridge, options: WebAuthMirrorOptions = {}): () => void {
  const mirror = createWebAuthMirror(auth, options);
  void mirror.sync();
  const timer = setInterval(() => void mirror.sync(), options.intervalMs ?? 1500);
  return () => {
    clearInterval(timer);
    mirror.dispose();
  };
}
