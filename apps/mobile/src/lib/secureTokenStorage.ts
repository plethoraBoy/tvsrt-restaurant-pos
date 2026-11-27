import type { TokenPair, TokenStorage } from "@restaurant-pos/api-client";
import { STORAGE_KEYS } from "@restaurant-pos/shared";
import * as SecureStore from "expo-secure-store";
import { reportBootFailure } from "./bootSafety";

// ApiClient's TokenStorage contract is synchronous, while SecureStore is
// asynchronous. Keep an in-memory mirror that is hydrated during bootstrap.
// Hydration and every write share one queue so overlapping token refreshes and
// logout cannot roll the in-memory cache back to an older token pair.
let cachedTokens: TokenPair | null = null;
let hydration: Promise<void> | null = null;
let writeQueue: Promise<void> = Promise.resolve();

/** Run tasks strictly one at a time while preserving each task's own result. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const operation = writeQueue.then(task, task);
  writeQueue = operation.then(
    () => undefined,
    () => undefined,
  );
  return operation;
}

export function hydrateTokens(): Promise<void> {
  if (hydration) return hydration;
  hydration = enqueue(async () => {
    try {
      const raw = await SecureStore.getItemAsync(STORAGE_KEYS.auth);
      cachedTokens = raw ? (JSON.parse(raw) as TokenPair) : null;
    } catch (error) {
      cachedTokens = null;
      reportBootFailure("hydrate secure tokens", error);
    }
  });
  return hydration;
}

export function resetTokenHydration(): void {
  hydration = null;
}

async function persistTokens(tokens: TokenPair | null): Promise<void> {
  await hydrateTokens();
  return enqueue(async () => {
    const previous = cachedTokens;
    cachedTokens = tokens;
    try {
      if (tokens) {
        await SecureStore.setItemAsync(STORAGE_KEYS.auth, JSON.stringify(tokens));
      } else {
        await SecureStore.deleteItemAsync(STORAGE_KEYS.auth);
      }
    } catch (error) {
      cachedTokens = previous;
      reportBootFailure("persist secure tokens", error);
      throw error;
    }
  });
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
    void persistTokens(tokens).catch((error) => reportBootFailure("queue token write", error));
  },
  clear: () => {
    void persistTokens(null).catch((error) => reportBootFailure("queue token clear", error));
  },
};

export function hasTokens(): boolean {
  return Boolean(cachedTokens?.accessToken);
}
