/**
 * Typed, user-facing API errors for the new mobile POS client.
 * No React Native imports here so error mapping can be unit tested directly.
 */

export type PosErrorCode =
  | "PAIRING_INVALID"
  | "INVALID_CREDENTIALS"
  | "VALIDATION"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "SERVER_ERROR"
  | "UNKNOWN";

export class PosApiError extends Error {
  readonly code: PosErrorCode;
  readonly status: number;
  readonly retryable: boolean;

  constructor(message: string, code: PosErrorCode, status = 0) {
    super(message);
    this.name = "PosApiError";
    this.code = code;
    this.status = status;
    this.retryable = code === "NETWORK_ERROR" || code === "TIMEOUT" || code === "RATE_LIMITED";
  }
}

interface ErrorLike {
  message?: unknown;
  status?: unknown;
  code?: unknown;
  payload?: unknown;
}

function asErrorLike(value: unknown): ErrorLike {
  if (typeof value === "object" && value !== null) return value as ErrorLike;
  return { message: typeof value === "string" ? value : undefined };
}

function payloadCode(payload: unknown): string {
  if (typeof payload !== "object" || payload === null || !("code" in payload)) return "";
  const value = (payload as { code: unknown }).code;
  return typeof value === "string" ? value.toLowerCase() : "";
}

/** Convert any transport/API error into a typed POS error. */
export function toPosApiError(error: unknown): PosApiError {
  if (error instanceof PosApiError) return error;
  const like = asErrorLike(error);
  const status = typeof like.status === "number" ? like.status : 0;
  const code = payloadCode(like.payload);
  const message = typeof like.message === "string" ? like.message : "";

  if (code === "pairing.invalid") {
    return new PosApiError(friendlyMessage("PAIRING_INVALID"), "PAIRING_INVALID", status || 401);
  }
  if (status === 401 || code.includes("invalidcredentials")) {
    return new PosApiError(friendlyMessage("INVALID_CREDENTIALS"), "INVALID_CREDENTIALS", status || 401);
  }
  if (status === 429) return new PosApiError(friendlyMessage("RATE_LIMITED"), "RATE_LIMITED", status);
  if (status === 400 || code.startsWith("validation.")) {
    return new PosApiError(friendlyMessage("VALIDATION"), "VALIDATION", status || 400);
  }
  if (code === "timeout" || /timeout|aborted/i.test(message)) {
    return new PosApiError(friendlyMessage("TIMEOUT"), "TIMEOUT", status);
  }
  if (code === "network_error" || status === 0) {
    return new PosApiError(friendlyMessage("NETWORK_ERROR"), "NETWORK_ERROR", status);
  }
  if (status >= 500) return new PosApiError(friendlyMessage("SERVER_ERROR"), "SERVER_ERROR", status);
  return new PosApiError(friendlyMessage("UNKNOWN"), "UNKNOWN", status);
}

const FRIENDLY_MESSAGES: Record<PosErrorCode, string> = {
  PAIRING_INVALID: "Pairing failed. Scan the QR code again or re-enter the pairing token.",
  INVALID_CREDENTIALS: "That PIN doesn't match this user. Try again.",
  VALIDATION: "Check the details and try again.",
  RATE_LIMITED: "Too many attempts. Wait a moment and try again.",
  NETWORK_ERROR: "Can't reach the server. Check Wi-Fi and the server address.",
  TIMEOUT: "The server took too long to respond. Try again.",
  SERVER_ERROR: "The server had a problem. Try again.",
  UNKNOWN: "Something went wrong. Try again.",
};

export function friendlyMessage(code: PosErrorCode): string {
  return FRIENDLY_MESSAGES[code];
}

export function friendlyApiMessage(error: unknown): string {
  return toPosApiError(error).message;
}
