import type { TokenPair, TokenStorage } from "@restaurant-pos/api-client";
import { STORAGE_KEYS } from "@restaurant-pos/shared";

// expo-secure-store has no web implementation. The Expo web preview uses
// localStorage for the same durable token contract; native builds resolve
// secureTokenStorage.ts and keep using the OS keychain.
let cachedTokens: TokenPair | null = null;
let hydration: Promise<void> | null = null;

function store(): Storage {
  if (typeof window === "undefined" || !window.localStorage) {
    throw new Error("auth.storageUnavailable");
  }
  return window.localStorage;
}

export function hydrateTokens(): Promise<void> {
  if (!hydration) {
    hydration = (async () => {
      try {
        const raw = store().getItem(STORAGE_KEYS.auth);
        cachedTokens = raw ? (JSON.parse(raw) as TokenPair) : null;
      } catch {
        cachedTokens = null;
        hydration = null;
      }
    })();
  }
  return hydration;
}

export function resetTokenHydration(): void {
  hydration = null;
}

async function persistTokens(tokens: TokenPair | null): Promise<void> {
  await hydrateTokens();
  const previous = cachedTokens;
  cachedTokens = tokens;
  try {
    if (tokens) store().setItem(STORAGE_KEYS.auth, JSON.stringify(tokens));
    else store().removeItem(STORAGE_KEYS.auth);
  } catch (error) {
    cachedTokens = previous;
    throw error;
  }
}

/** Await this before declaring a login/session transition successful. */
export function persistTokensAsync(tokens: TokenPair): Promise<void> {
  return persistTokens(tokens);
}

/** Await this before navigating away after sign-out. */
export function clearTokensAsync(): Promise<void> {
  return persistTokens(null);
}

export const secureTokenStorage: TokenStorage = {
  getTokens: () => cachedTokens,
  setTokens: (tokens) => {
    void persistTokens(tokens).catch(() => undefined);
  },
  clear: () => {
    void persistTokens(null).catch(() => undefined);
  },
};

export function hasTokens(): boolean {
  return Boolean(cachedTokens?.accessToken);
}
