import { QueryClient } from "@tanstack/react-query";
import { isRetryableApiError } from "@/lib/api/errors";

export const DEFAULT_STALE_TIME = 30_000;
export const DEFAULT_GC_TIME = 5 * 60_000;
export const MAX_RETRIES = 3;
export const MAX_RETRY_DELAY = 30_000;

/**
 * Creates a fresh QueryClient per browser session. Never module-level: the App
 * Router can render on the server, and a shared client would leak cache
 * between requests/users. Providers.tsx already uses `useState` per mount.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_STALE_TIME,
        gcTime: DEFAULT_GC_TIME,
        // Bounded retries with backoff; 4xx (auth/validation/conflict) never retry.
        retry: (failureCount: number, error: unknown) =>
          failureCount < MAX_RETRIES && isRetryableApiError(error),
        retryDelay: (attemptIndex: number) =>
          Math.min(MAX_RETRY_DELAY, 1_000 * 2 ** attemptIndex) +
          Math.floor(Math.random() * 250),
        // Reconnect refetch stays on; window focus is opt-in per resource via
        // queryPolicy and is deliberately off by default.
        refetchOnReconnect: true,
        refetchOnWindowFocus: false,
      },
      mutations: {
        // Mutations are only retried explicitly by the offline outbox, which
        // reuses the same idempotency key.
        retry: false,
      },
    },
  });
}
