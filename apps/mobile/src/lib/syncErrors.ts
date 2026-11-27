export type SyncFailureKind = "retryable" | "terminal";

const RETRYABLE_CODES = new Set(["NETWORK_ERROR", "TIMEOUT", "ECONNABORTED", "ECONNRESET"]);

function readCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as Record<string, unknown>;
  const payload = record.payload as Record<string, unknown> | undefined;
  const candidate = payload?.code ?? record.code;
  return typeof candidate === "string" ? candidate : undefined;
}

function readStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as Record<string, unknown>;
  if (typeof record.status === "number") return record.status;
  if (typeof record.statusCode === "number") return record.statusCode;
  return undefined;
}

/**
 * Only transport failures and server-side failures are safe to replay.
 * A 4xx means the request itself was rejected; retrying (or queueing it)
 * duplicates a terminal error and makes the cart impossible to clear.
 */
export function classifySyncFailure(error: unknown): SyncFailureKind {
  const code = readCode(error);
  if (code && RETRYABLE_CODES.has(code)) return "retryable";
  const status = readStatus(error);
  if (status === 0) return "retryable";
  if (typeof status === "number" && status >= 500) return "retryable";
  return "terminal";
}

export function isRetryableSyncFailure(error: unknown): boolean {
  return classifySyncFailure(error) === "retryable";
}
