/** Zustand session store for the new mobile POS (pairing + PIN auth). */

import { create } from "zustand";
import { setApiBaseUrl } from "@/lib/api";
import { allowedBackendUrl, isProductionRuntime } from "@/lib/backendPolicy";
import { configureApi, setPosUnauthorizedHandler } from "@/lib/api/client";
import {
  clearConnection,
  clearSession,
  getCachedConnection,
  getCachedSession,
  hydrateSecureStorage,
  writeConnection,
  writeSession,
  type SessionUser,
} from "@/lib/storage/secure";
import { clearTokensAsync, persistTokensAsync } from "@/lib/secureTokenStorage";
import type { PinLoginResult } from "@/features/auth/pinRequest";
import type { GuardInput, SessionStatus } from "@/features/auth/guard";

export type ConnectionStatus = "unknown" | "online" | "offline" | "pairing-invalid";

interface SessionState extends GuardInput {
  serverUrl: string | null;
  pairingToken: string | null;
  user: SessionUser | null;
  recentUsers: SessionUser[];
  connectionStatus: ConnectionStatus;
  pendingSync: number;
  hydrate: () => Promise<void>;
  configureConnection: (input: { serverUrl: string; pairingToken: string }) => Promise<void>;
  signIn: (result: PinLoginResult) => Promise<void>;
  signOut: () => Promise<void>;
  forgetConnection: () => Promise<void>;
  setConnectionStatus: (status: ConnectionStatus) => void;
  /** Number of queued, not-yet-synced sales shown by the shell badge. */
  setPendingSync: (count: number) => void;
}

function rememberUser(users: SessionUser[], user: SessionUser): SessionUser[] {
  const key = (entry: SessionUser) => entry.id || entry.username || entry.name;
  return [user, ...users.filter((entry) => key(entry) !== key(user))].slice(0, 5);
}

export const useSessionStore = create<SessionState>((set, get) => ({
  status: "loading",
  configured: false,
  authenticated: false,
  serverUrl: null,
  pairingToken: null,
  user: null,
  recentUsers: [],
  connectionStatus: "unknown",
  pendingSync: 0,

  hydrate: async () => {
    await hydrateSecureStorage();
    const connection = getCachedConnection();
    const session = getCachedSession();
    if (connection) {
      configureApi(connection);
      // Keep the legacy API client on the same origin as the paired client.
      setApiBaseUrl(connection.serverUrl);
    }
    set({
      status: "ready",
      configured: Boolean(connection?.serverUrl),
      serverUrl: connection?.serverUrl ?? null,
      pairingToken: connection?.pairingToken ?? null,
      authenticated: Boolean(session?.accessToken),
      user: session?.user ?? null,
      recentUsers: session?.recentUsers ?? [],
      connectionStatus: connection ? "unknown" : "offline",
    });
  },

  configureConnection: async ({ serverUrl, pairingToken }) => {
    const devFlag = (globalThis as typeof globalThis & { __DEV__?: boolean }).__DEV__;
    const allowed = allowedBackendUrl(serverUrl, isProductionRuntime(devFlag));
    if (!allowed) throw new Error("Release builds require an HTTPS backend URL.");
    await writeConnection({ serverUrl: allowed, pairingToken });
    configureApi({ serverUrl: allowed, pairingToken });
    // Legacy feature hooks use `lib/api`; align it with the new paired client.
    setApiBaseUrl(allowed);
    set({
      configured: true,
      serverUrl: allowed,
      pairingToken,
      connectionStatus: "unknown",
      // A new backend origin invalidates any previous session.
      authenticated: false,
      user: null,
    });
    await clearSession().catch(() => undefined);
    await clearTokensAsync().catch(() => undefined);
  },

  signIn: async (result) => {
    const previous = get().recentUsers;
    const recentUsers = rememberUser(previous, result.user);
    await writeSession({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      ...(result.expiresAt ? { expiresAt: result.expiresAt } : {}),
      user: result.user,
      recentUsers,
    });
    // Bridge to the legacy client so untouched screens still see the same
    // signed-in origin. Failure here must not block the new shell.
    await persistTokensAsync({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      ...(result.expiresAt ? { expiresAt: result.expiresAt } : {}),
    }).catch(() => undefined);
    set({ authenticated: true, user: result.user, recentUsers });
  },

  signOut: async () => {
    await clearSession().catch(() => undefined);
    await clearTokensAsync().catch(() => undefined);
    set({ authenticated: false, user: null, connectionStatus: get().configured ? "unknown" : "offline" });
  },

  forgetConnection: async () => {
    await clearConnection().catch(() => undefined);
    await clearSession().catch(() => undefined);
    await clearTokensAsync().catch(() => undefined);
    set({
      configured: false,
      serverUrl: null,
      pairingToken: null,
      authenticated: false,
      user: null,
      recentUsers: [],
      connectionStatus: "offline",
    });
  },

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setPendingSync: (count) => set({ pendingSync: Math.max(0, Math.round(count)) }),
}));

/** A definitive 401 ends the new session as well as the legacy one. */
setPosUnauthorizedHandler(() => {
  void useSessionStore.getState().signOut();
});

/** Snapshot used by the pure route guard. */
export function sessionGuardInput(): GuardInput {
  const { status, configured, authenticated } = useSessionStore.getState();
  return { status: status as SessionStatus, configured, authenticated };
}
