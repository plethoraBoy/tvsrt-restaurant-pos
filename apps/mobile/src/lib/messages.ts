import {
  MESSAGES,
  resolveApiMessage,
  translate,
  type Locale,
} from "@restaurant-pos/shared";

const STABLE_KEY = /^[a-z][a-z0-9]*(?:\.[A-Za-z0-9_]+)+$/;

const NETWORK_CODES = new Set([
  "NETWORK_ERROR",
  "ERR_NETWORK",
  "ECONNABORTED",
  "ECONNRESET",
]);
const TIMEOUT_CODES = new Set(["TIMEOUT"]);
const API_ERROR_CODES = new Set([
  "API_ERROR",
  "NETWORK_ERROR",
  "ERR_NETWORK",
  "ECONNABORTED",
  "ECONNRESET",
  "TIMEOUT",
]);

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

function readPath(source: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((value, segment) => {
    if (typeof value === "object" && value !== null && segment in value) {
      return (value as Record<string, unknown>)[segment];
    }
    return undefined;
  }, source);
}

function isKnownKey(key: string): boolean {
  return (
    typeof readPath(MESSAGES.en, key) === "string" ||
    typeof readPath(MESSAGES.ta, key) === "string"
  );
}

function normalizeKnownKey(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const key = value.trim();
  if (!STABLE_KEY.test(key) || !isKnownKey(key)) return undefined;
  return key;
}

function readApiCode(error: unknown): string | undefined {
  const record = asRecord(error);
  const payload = asRecord(record?.payload);
  const response = asRecord(record?.response);
  const data = asRecord(response?.data);
  const code = data?.code ?? payload?.code ?? data?.error ?? record?.code;
  return typeof code === "string" && code.trim() ? code.trim() : undefined;
}

function readApiStatus(error: unknown): number | undefined {
  const record = asRecord(error);
  const payload = asRecord(record?.payload);
  const response = asRecord(record?.response);
  const data = asRecord(response?.data);
  const status =
    data?.statusCode ??
    response?.status ??
    payload?.statusCode ??
    payload?.status ??
    record?.statusCode ??
    record?.status;
  const number = typeof status === "number" ? status : Number(status);
  return Number.isFinite(number) && number >= 400 ? number : undefined;
}

function looksLikeApiError(error: unknown): boolean {
  const record = asRecord(error);
  if (!record) return false;
  const code = readApiCode(error);
  return (
    record.name === "ApiError" ||
    typeof record.status === "number" ||
    "payload" in record ||
    "response" in record ||
    (typeof code === "string" && API_ERROR_CODES.has(code))
  );
}

/** Translate a stable catalog key, falling back to a local message for free text. */
export function translateKnownMessage(
  locale: Locale,
  message: unknown,
  fallbackKey: string,
): string {
  return translate(locale, normalizeKnownKey(message) ?? fallbackKey);
}

/**
 * Convert any thrown value to a locale-independent catalog key.
 * Used for persisted sync errors, which must never store a language snapshot.
 */
export function resolveErrorKey(error: unknown, fallbackKey: string): string {
  const record = asRecord(error);
  const stableKey =
    normalizeKnownKey(record?.message) ?? normalizeKnownKey(record?.code);
  if (stableKey) return stableKey;
  if (!looksLikeApiError(error)) return fallbackKey;

  const code = readApiCode(error);
  if (code && TIMEOUT_CODES.has(code)) return "api.errors.timeout";
  if (code && NETWORK_CODES.has(code)) return "api.errors.network";
  if (code) {
    const key = `api.errors.${code}`;
    if (isKnownKey(key)) return key;
    if (code.startsWith("validation.") && isKnownKey(code)) return code;
  }

  switch (readApiStatus(error)) {
    case 400:
      return "api.errors.badRequest";
    case 401:
      return "api.errors.unauthorized";
    case 403:
      return "api.errors.forbidden";
    case 404:
      return "api.errors.notFound";
    case 409:
      return "api.errors.conflict";
    case 422:
      return "api.errors.validationFailed";
    default:
      return "api.errors.internal";
  }
}

/**
 * Localize an error without ever rendering backend/free-text wording.
 *
 * Validation and storage errors in this app throw stable catalog keys; API and
 * network failures are delegated to the shared status/code resolver.
 */
export function resolveLocalizedError(
  locale: Locale,
  error: unknown,
  fallbackKey: string,
): string {
  const record = asRecord(error);
  const stableKey =
    normalizeKnownKey(record?.message) ?? normalizeKnownKey(record?.code);
  if (stableKey) return translate(locale, stableKey);
  if (looksLikeApiError(error)) return resolveApiMessage(locale, error);
  return translate(locale, fallbackKey);
}
