import { API_ROUTES } from "@restaurant-pos/configuration";
import { createApiClient, type TokenPair, type TokenStorage } from "@restaurant-pos/api-client";
import { describe, expect, it, vi } from "vitest";

function tokenStorage(): TokenStorage & { clear: ReturnType<typeof vi.fn> } {
  let tokens: TokenPair | null = {
    accessToken: "access-1",
    refreshToken: "refresh-1"
  };
  return {
    getTokens: () => tokens,
    setTokens: (next) => {
      tokens = next;
    },
    clear: vi.fn(() => {
      tokens = null;
    })
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function clientWith(fetchImpl: typeof fetch, storage: TokenStorage, onUnauthorized: () => void) {
  return createApiClient({
    baseUrl: "http://127.0.0.1:4000/api",
    storage,
    fetchImpl,
    onUnauthorized
  });
}

describe("mobile auth bootstrap contract", () => {
  it("keeps the session on a transient /auth/me 5xx", async () => {
    const storage = tokenStorage();
    const onUnauthorized = vi.fn();
    const client = clientWith(
      vi.fn(async () => json(503, { message: "maintenance" })) as unknown as typeof fetch,
      storage,
      onUnauthorized,
    );

    await expect(client.get(API_ROUTES.auth.me)).rejects.toMatchObject({ status: 503 });
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(storage.getTokens()?.accessToken).toBe("access-1");
  });

  it("keeps the session when /auth/me cannot reach the backend", async () => {
    const storage = tokenStorage();
    const onUnauthorized = vi.fn();
    const client = clientWith(
      vi.fn(async () => {
        throw new Error("offline");
      }) as unknown as typeof fetch,
      storage,
      onUnauthorized,
    );

    await expect(client.get(API_ROUTES.auth.me)).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(storage.getTokens()).not.toBeNull();
  });

  it("ends the session only when refresh rejects with 401", async () => {
    const storage = tokenStorage();
    const onUnauthorized = vi.fn();
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith(API_ROUTES.auth.refresh)) return json(401, { message: "invalid refresh" });
      return json(401, { message: "expired" });
    }) as unknown as typeof fetch;
    const client = clientWith(fetchImpl, storage, onUnauthorized);

    await expect(client.get(API_ROUTES.auth.me)).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(storage.clear).toHaveBeenCalledTimes(1);
  });

  it("does not end the session when refresh itself fails transiently", async () => {
    const storage = tokenStorage();
    const onUnauthorized = vi.fn();
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith(API_ROUTES.auth.refresh)) throw new Error("offline");
      return json(401, { message: "expired" });
    }) as unknown as typeof fetch;
    const client = clientWith(fetchImpl, storage, onUnauthorized);

    await expect(client.get(API_ROUTES.auth.me)).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(storage.getTokens()).not.toBeNull();
  });
});
