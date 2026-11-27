/**
 * New mobile POS API client.
 *
 * It reuses the workspace client for token refresh semantics, but adds the
 * pairing token header to *every* request through a fetch wrapper (including
 * refresh and absolute-URL health probes). The base URL and token are held in
 * the secure storage cache, so pairing survives a process restart.
 */

import { createApiClient, type TokenPair, type TokenStorage } from "@restaurant-pos/api-client";
import { getCachedConnection, getCachedTokens, updateCachedTokens } from "@/lib/storage/secure";
import { toPosApiError } from "./errors";
import { applyDeviceHeader } from "./deviceHeaders";
import { applyPairingToken } from "./pairingHeaders";

let pairingToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

/** Register the store callback that ends the session after a definitive 401. */
export function setPosUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export function getPairingToken(): string | null {
  return pairingToken;
}

export function setPairingToken(token: string | null | undefined): void {
  const trimmed = token?.trim();
  pairingToken = trimmed || null;
}

/** Apply the current pairing token to every fetch, without changing callers. */
const pairedFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    headers: applyDeviceHeader(applyPairingToken(init?.headers, pairingToken)),
  });

const tokenStorage: TokenStorage = {
  getTokens: (): TokenPair | null => getCachedTokens(),
  setTokens: (tokens) => {
    // Refresh rotates tokens: update the cache immediately, queue persistence.
    updateCachedTokens(tokens);
  },
  clear: () => {
    // A definitive 401 clears the stored session; the guard then sends the
    // user back to login via the Zustand store's unauthorized callback.
    updateCachedTokens(null);
  },
};

export const posApi = createApiClient({
  baseUrl: getCachedConnection()?.serverUrl ?? "http://localhost:3000/api",
  storage: tokenStorage,
  fetchImpl: pairedFetch,
  onUnauthorized: () => unauthorizedHandler?.(),
});

/** Apply persisted (or freshly scanned) pairing details to the live client. */
export function configureApi(connection: { serverUrl: string; pairingToken: string }): void {
  posApi.setBaseUrl(connection.serverUrl);
  setPairingToken(connection.pairingToken);
}

/** Re-run any API call and normalize its failure into a typed POS error. */
export async function posRequest<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw toPosApiError(error);
  }
}
