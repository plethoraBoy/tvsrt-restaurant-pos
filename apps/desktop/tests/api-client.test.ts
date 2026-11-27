import { describe, expect, it, vi } from "vitest";
import { DesktopApiClient } from "../src/main/api-client";
import type { ElectronApi, FetchResponseLike } from "../src/types/electron";

function response(status: number, body: unknown): FetchResponseLike {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => "application/json" },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function createClient(fetchMock: ReturnType<typeof vi.fn>, tokens = { accessToken: "access-1", refreshToken: "refresh-1" }) {
  let current = { ...tokens };
  return {
    client: new DesktopApiClient({
      electron: { net: { isOnline: () => true, fetch: fetchMock } } as unknown as ElectronApi,
      baseUrl: "https://skyview-all-api.onrender.com/api",
      tokenProvider: () => current,
      setTokens: (next: typeof current) => {
        current = next;
      },
      clearTokens: () => {
        current = { accessToken: "", refreshToken: "" };
      },
    }),
    getTokens: () => current,
  };
}

describe("DesktopApiClient", () => {
  it("sends tokenized requests through Electron net.fetch", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, [{ id: "item-1" }]));
    const { client } = createClient(fetchMock);

    const result = await client.request({
      method: "GET",
      path: "/api/menu-items",
      query: { categoryId: "cat-1" },
    });

    expect(result.ok).toBe(true);
    expect(result.data).toEqual([{ id: "item-1" }]);
    const [url, init] = fetchMock.mock.calls[0]! as [string, { headers: Record<string, string>; method: string }];
    expect(url).toBe("https://skyview-all-api.onrender.com/api/menu-items?categoryId=cat-1");
    expect(init.headers.Authorization).toBe("Bearer access-1");
    expect(init.method).toBe("GET");
  });

  it("refreshes once and retries a 401, keeping tokens in the main process", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(401, { code: "UNAUTHORIZED", message: "expired" }))
      .mockResolvedValueOnce(response(200, { accessToken: "access-2", refreshToken: "refresh-2" }))
      .mockResolvedValueOnce(response(200, { ok: true }));
    const { client, getTokens } = createClient(fetchMock);

    const result = await client.request({ method: "GET", path: "/auth/me" });

    expect(result.ok).toBe(true);
    expect(getTokens()).toEqual({ accessToken: "access-2", refreshToken: "refresh-2" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const retryCall = fetchMock.mock.calls[2]! as [string, { headers: Record<string, string> }];
    expect(retryCall[1].headers.Authorization).toBe("Bearer access-2");
  });

  it("returns OFFLINE for transport failures", async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error("network down")));
    const { client } = createClient(fetchMock);

    const result = await client.request({ method: "POST", path: "/orders", body: { type: "TAKEAWAY" } });

    expect(result).toMatchObject({
      ok: false,
      status: 0,
      error: { code: "OFFLINE" },
    });
  });
});
