/**
 * Pure mapping for POST /api/auth/pin-login and its response.
 * The backend requires exactly one identifier (userId OR username) plus a
 * 4-8 digit PIN string.
 */

export interface PinLoginInput {
  userId?: string | null;
  username?: string | null;
  pin: string;
}

export interface PinLoginRequest {
  userId?: string;
  username?: string;
  pin: string;
}

export interface PinLoginUser {
  id?: unknown;
  username?: unknown;
  name?: unknown;
  role?: unknown;
  permissions?: unknown;
}

export interface PinLoginResult {
  accessToken: string;
  refreshToken: string;
  expiresAt?: string;
  user: {
    id: string;
    username?: string | null;
    name: string;
    role?: string | null;
    permissions?: string[];
  };
}

export const PIN_RULE = "Enter a 4 to 8 digit PIN.";

export function toPinLoginRequest(input: PinLoginInput): PinLoginRequest {
  const userId = typeof input.userId === "string" ? input.userId.trim() : "";
  const username = typeof input.username === "string" ? input.username.trim() : "";
  if (userId && username) throw new Error("Choose one user before entering a PIN.");
  if (!userId && !username) throw new Error("Choose a staff user first.");

  const pin = input.pin.trim();
  if (!/^\d{4,8}$/.test(pin)) throw new Error(PIN_RULE);

  return userId ? { userId, pin } : { username, pin };
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function asStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const entries = value.filter((entry): entry is string => typeof entry === "string");
  return entries.length ? entries : undefined;
}

/** Normalize the backend AuthResponse into the session shape we persist. */
export function toPinLoginResult(payload: unknown): PinLoginResult {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("The server returned an empty response.");
  }
  const record = payload as Record<string, unknown>;
  const accessToken = asString(record.accessToken);
  const refreshToken = asString(record.refreshToken);
  if (!accessToken || !refreshToken) throw new Error("The server did not return session tokens.");

  const rawUser = (record.user ?? {}) as PinLoginUser;
  const id = asString(rawUser.id);
  if (!id) throw new Error("The server did not identify the signed-in user.");

  const expiresAt = asString(record.expiresAt);
  return {
    accessToken,
    refreshToken,
    ...(expiresAt ? { expiresAt } : {}),
    user: {
      id,
      username: asString(rawUser.username) || null,
      name: asString(rawUser.name, asString(rawUser.username, "Staff member")),
      role: asString(rawUser.role) || null,
      ...(asStringArray(rawUser.permissions) ? { permissions: asStringArray(rawUser.permissions) } : {}),
    },
  };
}
