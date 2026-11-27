import { describe, expect, it } from "vitest";
import {
  createQueryClient,
  DEFAULT_GC_TIME,
  DEFAULT_STALE_TIME,
  MAX_RETRIES,
} from "../../src/lib/query/client";

describe("QueryClient factory", () => {
  it("creates a fresh client per call", () => {
    expect(createQueryClient()).not.toBe(createQueryClient());
  });

  it("sets centralized query defaults", () => {
    const defaults = createQueryClient().getDefaultOptions().queries;
    expect(defaults?.staleTime).toBe(DEFAULT_STALE_TIME);
    expect(defaults?.gcTime).toBe(DEFAULT_GC_TIME);
    expect(defaults?.refetchOnReconnect).toBe(true);
    expect(defaults?.refetchOnWindowFocus).toBe(false);
  });

  it("retries transient failures but never 4xx", () => {
    const retry = createQueryClient().getDefaultOptions().queries?.retry as
      | ((count: number, error: unknown) => boolean)
      | undefined;
    expect(retry).toBeTypeOf("function");
    const serverError = { response: { status: 503 } };
    const validationError = { response: { status: 422 } };
    expect(retry?.(0, serverError)).toBe(true);
    expect(retry?.(0, validationError)).toBe(false);
    expect(retry?.(MAX_RETRIES, serverError)).toBe(false);
  });

  it("bounds the retry delay", () => {
    const delay = createQueryClient().getDefaultOptions().queries?.retryDelay as
      | ((attempt: number) => number)
      | undefined;
    expect(delay).toBeTypeOf("function");
    expect(delay?.(0)).toBeGreaterThanOrEqual(1_000);
    expect(delay?.(20)).toBeLessThanOrEqual(30_250);
  });
});
