/**
 * Reachability + pairing probe with a hard timeout and exponential backoff.
 * Pure enough to unit test with an injected fetch and sleep function.
 */

import { applyPairingToken } from "@/lib/api/pairingHeaders";

export type ProbeStatus = "online" | "offline" | "pairing-invalid";

export interface ProbeResult {
  status: ProbeStatus;
  attempts: number;
}

export interface ProbeOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  attempts?: number;
  sleep?: (ms: number) => Promise<void>;
}

export const DEFAULT_PROBE_TIMEOUT_MS = 4000;
export const DEFAULT_PROBE_ATTEMPTS = 3;

/** 0, 800, 1600, 3200ms … capped at 5s. */
export function backoffDelay(attempt: number): number {
  if (attempt <= 0) return 0;
  return Math.min(800 * 2 ** (attempt - 1), 5000);
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  token: string | null,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          controller.abort();
        }, timeoutMs)
      : null;
  try {
    return await fetchImpl(url, {
      method: "GET",
      headers: applyPairingToken(undefined, token),
      signal: controller.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function isPairingRejected(response: Response): Promise<boolean> {
  if (response.status !== 401) return false;
  try {
    const payload = (await response.clone().json()) as { code?: unknown };
    return payload?.code === "pairing.invalid";
  } catch {
    return false;
  }
}

/**
 * Probe a protected API route through the desktop's `/api` proxy. A 401 is the
 * expected response without a bearer token and proves the proxy and pairing
 * header are working. The Next standalone server does not expose `/health`, so
 * probing it would always fail on a correctly paired desktop.
 */
export async function probeConnection(serverUrl: string, token: string | null, options: ProbeOptions = {}): Promise<ProbeResult> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
  const attempts = Math.max(1, options.attempts ?? DEFAULT_PROBE_ATTEMPTS);
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const base = serverUrl.replace(/\/+$/, "");

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) await sleep(backoffDelay(attempt));
    try {
      const protectedCheck = await fetchWithTimeout(fetchImpl, `${base}/auth/me`, token, timeoutMs);
      if (await isPairingRejected(protectedCheck)) {
        return { status: "pairing-invalid", attempts: attempt + 1 };
      }
      // 401 (no bearer token yet) and 2xx both prove the API proxy is reachable.
      if (protectedCheck.ok || protectedCheck.status === 401) {
        return { status: "online", attempts: attempt + 1 };
      }
      throw new Error(`API probe failed (${protectedCheck.status})`);
    } catch {
      // Network/timeout failures are retryable; a pairing rejection is final.
    }
  }
  return { status: "offline", attempts };
}
