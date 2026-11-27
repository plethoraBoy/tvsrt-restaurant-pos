import type { TokenPair } from "@restaurant-pos/api-client";
import type { ApiRequest, ApiResponse } from "../shared/contract";
import type { ElectronApi } from "../types/electron";

export interface ApiClientOptions {
  electron: ElectronApi;
  baseUrl: string;
  tokenProvider: () => TokenPair | null;
  setTokens: (tokens: TokenPair) => void;
  clearTokens: () => void;
  timeoutMs?: number;
}

const PUBLIC_AUTH_PATHS = [
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
  "/auth/password-reset/request",
  "/auth/password-reset/confirm",
];

function relativePath(raw: string): string {
  let path = (raw.split("?")[0] ?? "").trim();
  if (!path) return "/";
  if (path.startsWith("/api/")) path = path.slice(4);
  if (path === "/api") path = "/";
  return path.startsWith("/") ? path : `/${path}`;
}

function isPublicAuthPath(path: string): boolean {
  return PUBLIC_AUTH_PATHS.some((candidate) => path === candidate || path.endsWith(candidate));
}

function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    for (const key of ["message", "error"]) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value;
    }
  }
  return fallback;
}

function errorCode(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const value = (body as Record<string, unknown>).code;
    if (typeof value === "string" && value.trim()) return value;
  }
  return fallback;
}

/**
 * Main-process API client. The renderer reaches the backend only through the
 * validated `api:request` IPC channel; tokens remain in Electron safeStorage.
 */
export class DesktopApiClient {
  private readonly timeoutMs: number;

  constructor(private readonly options: ApiClientOptions) {
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  async request(input: ApiRequest): Promise<ApiResponse> {
    return this.send(input, false);
  }

  private async send(input: ApiRequest, retried: boolean): Promise<ApiResponse> {
    const path = relativePath(input.path);
    const url = new URL(`${this.options.baseUrl.replace(/\/+$/, "")}${path}`);
    for (const [key, value] of Object.entries(input.query ?? {}) as [string, string][]) {
      url.searchParams.set(key, value);
    }

    const tokens = this.options.tokenProvider();
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
    };
    if (tokens?.accessToken && !isPublicAuthPath(path)) {
      headers.Authorization = `Bearer ${tokens.accessToken}`;
    }
    if (input.idempotencyKey) headers["Idempotency-Key"] = input.idempotencyKey;

    let response: Awaited<ReturnType<NonNullable<ElectronApi["net"]["fetch"]>>>;
    try {
      const fetchFn = this.options.electron.net.fetch ?? globalThis.fetch;
      response = await fetchFn(url.toString(), {
        method: input.method,
        headers,
        ...(input.body !== undefined && input.method !== "GET" ? { body: JSON.stringify(input.body) } : {}),
        ...(typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? { signal: AbortSignal.timeout(this.timeoutMs) }
          : {}),
      });
    } catch {
      return {
        status: 0,
        ok: false,
        error: { status: 0, code: "OFFLINE", message: "Network unavailable" },
      };
    }

    const body = await this.parseBody(response);
    if (response.status === 401 && !retried && !isPublicAuthPath(path) && tokens?.refreshToken) {
      const refreshed = await this.refresh(tokens.refreshToken);
      if (refreshed) return this.send(input, true);
      this.options.clearTokens();
    }

    if (!response.ok) {
      return {
        status: response.status,
        ok: false,
        error: {
          status: response.status,
          code: errorCode(body, `HTTP_${response.status}`),
          message: errorMessage(body, `Request failed (${response.status})`),
        },
      };
    }

    return { status: response.status, ok: true, data: body };
  }

  private async refresh(refreshToken: string): Promise<boolean> {
    const fetchFn = this.options.electron.net.fetch ?? globalThis.fetch;
    try {
      const response = await fetchFn(`${this.options.baseUrl.replace(/\/+$/, "")}/auth/refresh`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) return false;
      const body = (await this.parseBody(response)) as Record<string, unknown>;
      const accessToken = typeof body.accessToken === "string" ? body.accessToken : null;
      const nextRefreshToken = typeof body.refreshToken === "string" ? body.refreshToken : null;
      if (!accessToken || !nextRefreshToken) return false;
      this.options.setTokens({ accessToken, refreshToken: nextRefreshToken });
      return true;
    } catch {
      return false;
    }
  }

  private async parseBody(response: Awaited<ReturnType<NonNullable<ElectronApi["net"]["fetch"]>>>): Promise<unknown> {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        return await response.json();
      } catch {
        return null;
      }
    }
    const text = await response.text();
    return text || null;
  }
}
