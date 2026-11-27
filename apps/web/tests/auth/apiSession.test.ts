import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

interface TestRequestConfig {
  headers: Record<string, string>;
  url?: string;
}

type RequestHandler = (config: TestRequestConfig) => TestRequestConfig;
type RejectedHandler = (error: {
  response?: { status?: number };
  config: TestRequestConfig;
}) => Promise<unknown>;

const requestHandlers = (
  api.interceptors.request as unknown as { handlers: Array<{ fulfilled: RequestHandler }> }
).handlers;
const responseHandlers = (
  api.interceptors.response as unknown as { handlers: Array<{ rejected: RejectedHandler }> }
).handlers;

const handleRequest = requestHandlers[0].fulfilled;
const handleUnauthorized = responseHandlers[0].rejected;
const unauthorized = (url: string) => ({
  response: { status: 401 },
  config: { url, headers: {} },
});

describe("web API session handling", () => {
  let adapter: (config: TestRequestConfig) => Promise<{
    status: number;
    statusText: string;
    headers: Record<string, string>;
    config: TestRequestConfig;
    data: TestRequestConfig;
  }>;

  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
    adapter = vi.fn(async (config: TestRequestConfig) => ({
      status: 200,
      statusText: "OK",
      headers: {},
      config,
      data: config,
    }));
    api.defaults.adapter = adapter as unknown as typeof api.defaults.adapter;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("adds the current access token to protected requests", () => {
    useAuthStore.setState({ accessToken: "token-1" });
    const config: TestRequestConfig = { headers: {} };
    handleRequest(config);
    expect(config.headers.Authorization).toBe("Bearer token-1");
  });

  it("single-flights refresh and retries every concurrent 401 with the rotated token", async () => {
    useAuthStore.setState({ accessToken: "expired", refreshToken: "refresh-old" });
    localStorage.setItem("user", JSON.stringify({ id: "u1", name: "User", email: "u@x.test", role: "Cashier" }));
    const post = vi.spyOn(api, "post").mockResolvedValue({
      data: { accessToken: "access-new", refreshToken: "refresh-new" },
    });

    const [first, second] = (await Promise.all([
      handleUnauthorized(unauthorized("/orders")),
      handleUnauthorized(unauthorized("/kitchen/tickets")),
    ])) as Array<{ config: TestRequestConfig }>;

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/auth/refresh", { refreshToken: "refresh-old" });
    expect(first.config.headers.Authorization).toBe("Bearer access-new");
    expect(second.config.headers.Authorization).toBe("Bearer access-new");
    expect(useAuthStore.getState().accessToken).toBe("access-new");
    expect(useAuthStore.getState().refreshToken).toBe("refresh-new");
    expect(useAuthStore.getState().accessToken).toBe("access-new");
    expect(adapter).toHaveBeenCalledTimes(2);
  });

  it("does not refresh or clear the session on public login failures", async () => {
    useAuthStore.setState({ accessToken: "stale-access", refreshToken: "stale-refresh" });
    const post = vi.spyOn(api, "post");
    const error = unauthorized("/auth/login");

    await expect(handleUnauthorized(error)).rejects.toBe(error);

    expect(post).not.toHaveBeenCalled();
    expect(useAuthStore.getState().accessToken).toBe("stale-access");
    expect(useAuthStore.getState().refreshToken).toBe("stale-refresh");
    expect(adapter).not.toHaveBeenCalled();
  });

  it("clears the session when a protected request has no refresh token", async () => {
    const originalLocation = window.location;
    const replace = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { pathname: "/en/orders", replace },
    });
    useAuthStore.setState({ accessToken: "expired" });
    const error = unauthorized("/orders");

    try {
      await expect(handleUnauthorized(error)).rejects.toBe(error);

      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(replace).toHaveBeenCalledWith("/en/login");
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
    }
  });

  it("clears the session exactly once when refresh fails", async () => {
    const originalLocation = window.location;
    const replace = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { pathname: "/en/orders", replace },
    });
    useAuthStore.setState({ accessToken: "expired", refreshToken: "refresh-old" });
    const post = vi.spyOn(api, "post").mockRejectedValue(new Error("refresh rejected"));
    const error = unauthorized("/orders");

    try {
      await expect(handleUnauthorized(error)).rejects.toBe(error);

      expect(post).toHaveBeenCalledTimes(1);
      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(useAuthStore.getState().refreshToken).toBeNull();
      expect(useAuthStore.getState().user).toBeNull();
      expect(adapter).not.toHaveBeenCalled();
      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith("/en/login");
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
    }
  });
});
