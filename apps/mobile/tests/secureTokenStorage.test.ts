import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const secureStore = vi.hoisted(() => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

vi.mock("expo-secure-store", () => secureStore);

import {
  clearTokensAsync,
  hasTokens,
  hydrateTokens,
  persistTokensAsync,
  resetTokenHydration,
  secureTokenStorage,
} from "@/lib/secureTokenStorage";

const tokenA = { accessToken: "A", refreshToken: "refresh-A" };
const tokenB = { accessToken: "B", refreshToken: "refresh-B" };

beforeEach(() => {
  vi.clearAllMocks();
  resetTokenHydration();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  secureStore.getItemAsync.mockResolvedValue(null);
  secureStore.setItemAsync.mockResolvedValue(undefined);
  secureStore.deleteItemAsync.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("secure token write queue", () => {
  it("serializes overlapping writes and keeps the newest token pair", async () => {
    const written: string[] = [];
    secureStore.setItemAsync.mockImplementation(async (_key, value) => {
      written.push((JSON.parse(String(value)) as { accessToken: string }).accessToken);
    });

    secureTokenStorage.setTokens(tokenA);
    secureTokenStorage.setTokens(tokenB);
    // Awaited write flushes the queue so ordering can be asserted deterministically.
    await persistTokensAsync(tokenB);

    expect(written).toEqual(["A", "B", "B"]);
    expect(secureTokenStorage.getTokens()).toEqual(tokenB);
    expect(hasTokens()).toBe(true);
  });

  it("rolls the in-memory cache back when a write fails", async () => {
    secureStore.setItemAsync.mockRejectedValueOnce(new Error("disk full"));

    await expect(persistTokensAsync(tokenA)).rejects.toThrow("disk full");
    expect(secureTokenStorage.getTokens()).toBeNull();
    expect(hasTokens()).toBe(false);
  });

  it("hydrates once and clears both store and cache on sign-out", async () => {
    secureStore.getItemAsync.mockResolvedValue(JSON.stringify(tokenA));

    await hydrateTokens();
    await hydrateTokens();
    expect(secureStore.getItemAsync).toHaveBeenCalledTimes(1);
    expect(secureTokenStorage.getTokens()).toEqual(tokenA);

    await clearTokensAsync();
    expect(secureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
    expect(secureTokenStorage.getTokens()).toBeNull();
    expect(hasTokens()).toBe(false);
  });
});
