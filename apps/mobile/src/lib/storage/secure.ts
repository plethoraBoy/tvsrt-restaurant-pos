/**
 * Small expo-secure-store wrapper for POS pairing and session state.
 *
 * SecureStore is asynchronous while the shared ApiClient's TokenStorage
 * contract is synchronous, so every value also has an in-memory mirror that is
 * filled by `hydrateSecureStorage()` during boot. Web/unsupported devices fall
 * back to memory only (no secret is written to AsyncStorage).
 */

import type { TokenPair } from "@restaurant-pos/api-client";
import * as SecureStore from "expo-secure-store";

const KEYS = {
  connection: "skyview.pos.connection.v1",
  session: "skyview.pos.session.v1",
} as const;

export interface StoredConnection {
  serverUrl: string;
  pairingToken: string;
}

export interface SessionUser {
  id: string;
  username?: string | null;
  name: string;
  role?: string | null;
  permissions?: string[];
}

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresAt?: string;
  user: SessionUser;
  recentUsers: SessionUser[];
}

let connectionCache: StoredConnection | null = null;
let sessionCache: StoredSession | null = null;
let hydrated = false;

async function read(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function write(key: string, value: string | null): Promise<void> {
  try {
    if (value === null) await SecureStore.deleteItemAsync(key);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    // The memory mirror remains authoritative for this run when native storage
    // is unavailable (simulator/web). Persistence errors are surfaced by
    // callers that need to guarantee a secret survived a restart.
    throw new Error("Secure storage is unavailable on this device.");
  }
}

export function getCachedConnection(): StoredConnection | null {
  return connectionCache;
}

export function getCachedSession(): StoredSession | null {
  return sessionCache;
}

export function getCachedTokens(): TokenPair | null {
  if (!sessionCache?.accessToken) return null;
  const { accessToken, refreshToken, expiresAt } = sessionCache;
  return { accessToken, refreshToken, expiresAt };
}

export async function hydrateSecureStorage(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  const [rawConnection, rawSession] = await Promise.all([read(KEYS.connection), read(KEYS.session)]);
  try {
    connectionCache = rawConnection ? (JSON.parse(rawConnection) as StoredConnection) : null;
  } catch {
    connectionCache = null;
  }
  try {
    sessionCache = rawSession ? (JSON.parse(rawSession) as StoredSession) : null;
  } catch {
    sessionCache = null;
  }
}

export async function writeConnection(connection: StoredConnection): Promise<void> {
  const previous = connectionCache;
  connectionCache = connection;
  try {
    await write(KEYS.connection, JSON.stringify(connection));
  } catch (error) {
    connectionCache = previous;
    throw error;
  }
}

export async function clearConnection(): Promise<void> {
  const previous = connectionCache;
  connectionCache = null;
  try {
    await write(KEYS.connection, null);
  } catch (error) {
    connectionCache = previous;
    throw error;
  }
}

export async function writeSession(session: StoredSession): Promise<void> {
  const previous = sessionCache;
  sessionCache = session;
  try {
    await write(KEYS.session, JSON.stringify(session));
  } catch (error) {
    sessionCache = previous;
    throw error;
  }
}

export async function clearSession(): Promise<void> {
  const previous = sessionCache;
  sessionCache = null;
  try {
    await write(KEYS.session, null);
  } catch (error) {
    sessionCache = previous;
    throw error;
  }
}

/**
 * Used by the ApiClient's synchronous token contract after a refresh. The
 * session user is preserved; the write is queued but the cache updates at once.
 */
export function updateCachedTokens(tokens: TokenPair | null): void {
  if (!sessionCache) return;
  if (!tokens) {
    void clearSession().catch(() => undefined);
    return;
  }
  void writeSession({ ...sessionCache, ...tokens }).catch(() => undefined);
}
