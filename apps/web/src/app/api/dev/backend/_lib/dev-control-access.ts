/**
 * Access checks shared by every `/api/dev/backend/*` route handler.
 *
 * Kept free of Next.js response helpers so the decision logic stays small and
 * easy to unit test. Route handlers turn a denial into a JSON response.
 */

export const DEV_CONTROL_TOKEN_HEADER = "x-dev-control-token";

type DevControlAccess =
  | { allowed: true }
  | { allowed: false; status: 401 | 403; error: string };

type EnvLike = Pick<NodeJS.ProcessEnv, "NODE_ENV"> & {
  DEV_CONTROL_TOKEN?: string;
  NEXT_PUBLIC_ENABLE_API_TESTER_WRITES?: string;
};

/**
 * Deny by default outside development. In development the legacy open behavior
 * is retained only when no DEV_CONTROL_TOKEN is configured; once configured,
 * every dev control request must present it explicitly.
 */
export function checkDevControlAccess(
  headers: Headers,
  env: EnvLike = process.env,
): DevControlAccess {
  if (env.NODE_ENV !== "development") {
    return {
      allowed: false,
      status: 403,
      error: "Dev backend controls are disabled outside development.",
    };
  }

  const expectedToken = env.DEV_CONTROL_TOKEN?.trim();
  if (!expectedToken) return { allowed: true };

  const providedToken = headers.get(DEV_CONTROL_TOKEN_HEADER)?.trim();
  if (!providedToken) {
    return {
      allowed: false,
      status: 401,
      error: `Dev control token is required in the ${DEV_CONTROL_TOKEN_HEADER} header.`,
    };
  }

  if (providedToken !== expectedToken) {
    return {
      allowed: false,
      status: 403,
      error: "Invalid dev control token.",
    };
  }

  return { allowed: true };
}

/** Opt-in flag surfaced to the admin API tester by the dev status route. */
export function apiTesterWritesEnabled(env: EnvLike = process.env): boolean {
  return env.NEXT_PUBLIC_ENABLE_API_TESTER_WRITES === "true";
}
