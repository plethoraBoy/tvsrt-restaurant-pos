import { resolveApiMessage, type Locale } from "@restaurant-pos/shared";

/**
 * One classification layer for API failures. It does not replace the existing
 * axios auth/refresh interceptors or the backend error envelope; it only gives
 * callers (Query retries, mutations, error UI) a stable shape.
 *
 * User-facing text always comes from `resolveApiMessage`, which deliberately
 * ignores backend free text and uses stable codes/statuses.
 */
export type ApiErrorKind = "network" | "auth" | "validation" | "conflict" | "server";

export interface ApiErrorInfo {
  kind: ApiErrorKind;
  status?: number;
  code?: string;
}

export interface NormalizedApiError extends ApiErrorInfo {
  message: string;
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : undefined;
}

function readCode(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function readStatus(value: unknown): number | undefined {
  const status = typeof value === "number" ? value : Number(value);
  return Number.isFinite(status) && status >= 400 ? status : undefined;
}

/** Classify without translating — safe for Query's retry predicate. */
export function classifyApiError(error: unknown): ApiErrorInfo {
  const direct = asRecord(error);
  const response = asRecord(direct?.response);
  const body = asRecord(response?.data);
  const payload = asRecord(direct?.payload);

  const code =
    readCode(body?.code) ??
    readCode(payload?.code) ??
    readCode(body?.error) ??
    readCode(direct?.code);
  const status =
    readStatus(body?.statusCode) ??
    readStatus(response?.status) ??
    readStatus(payload?.statusCode) ??
    readStatus(payload?.status) ??
    readStatus(direct?.statusCode) ??
    readStatus(direct?.status);

  if (
    code === "ERR_NETWORK" ||
    code === "ECONNABORTED" ||
    code === "ECONNRESET" ||
    code === "NETWORK_ERROR" ||
    code === "TIMEOUT" ||
    status === undefined
  ) {
    return { kind: "network", ...(code ? { code } : {}), ...(status ? { status } : {}) };
  }
  if (status === 401 || status === 403) return { kind: "auth", status, ...(code ? { code } : {}) };
  if (status === 409) return { kind: "conflict", status, ...(code ? { code } : {}) };
  if (status === 400 || status === 422 || code?.startsWith("validation.")) {
    return { kind: "validation", status, ...(code ? { code } : {}) };
  }
  return { kind: "server", status, ...(code ? { code } : {}) };
}

/** Build the object error UI consumes: classification plus localized safe text. */
export function normalizeApiError(error: unknown, locale: Locale): NormalizedApiError {
  return {
    ...classifyApiError(error),
    message: resolveApiMessage(locale, error),
  };
}

/** 4xx (including auth/conflict/validation) is never retried. */
export function isRetryableApiError(error: unknown): boolean {
  const { kind } = classifyApiError(error);
  return kind === "network" || kind === "server";
}
