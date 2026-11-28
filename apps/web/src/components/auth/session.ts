import type { AuthUser } from "@/store/authStore";

/** Remember-me preference. Tokens remain in localStorage for now (see E1 result doc). */
const REMEMBER_KEY = "skyview.rememberMe";

const ROLE_LANDING: Record<string, readonly string[]> = {
  "Super Admin": ["/", "/analytics", "/staff", "/pos"],
  "Restaurant Owner": ["/", "/analytics", "/reports"],
  "Branch Manager": ["/", "/pos", "/orders", "/inventory"],
  Cashier: ["/pos", "/orders", "/tables"],
  Waiter: ["/pos", "/orders", "/tables"],
  "Kitchen Staff": ["/kitchen", "/orders"],
  "Inventory Manager": ["/inventory", "/purchase-orders"],
  Accountant: ["/reports", "/analytics"],
};

const ROUTE_PERMISSION: Record<string, string> = {
  "/": "dashboard.view",
  "/analytics": "reports.view",
  "/inventory": "inventory.view",
  "/kitchen": "kitchen.view",
  "/orders": "orders.view",
  "/pos": "orders.view",
  "/purchase-orders": "inventory.view",
  "/reports": "reports.view",
  "/staff": "staff.view",
  "/tables": "tables.view",
};

const FALLBACK_ROUTES = [
  "/",
  "/pos",
  "/orders",
  "/kitchen",
  "/inventory",
  "/reports",
  "/staff",
  "/tables",
  "/analytics",
] as const;

export type SessionState = "active" | "warning" | "expired";

export interface SessionStateInput {
  refreshToken: string | null;
  lastActivity?: number;
  now?: number;
  remembered?: boolean;
}

/** Pick a role-preferred landing route, but only after checking effective permissions. */
export function resolveLandingRoute(user: Pick<AuthUser, "role" | "permissions"> | null): string | null {
  if (!user?.permissions?.length) return null;
  const permissions = new Set(user.permissions);
  const candidates = [...(ROLE_LANDING[user.role] ?? []), ...FALLBACK_ROUTES];
  for (const route of candidates) {
    const required = ROUTE_PERMISSION[route];
    if (!required || permissions.has(required)) return route;
  }
  // Any authenticated user with permissions gets a landing route. The shell
  // still enforces per-page permissions if this route is not usable.
  return "/";
}

export function getRememberMe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(REMEMBER_KEY) === "true";
  } catch {
    return false;
  }
}

export function setRememberMe(value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REMEMBER_KEY, String(value));
  } catch {
    // Storage can be disabled; the session continues without the preference.
  }
}

/** Read a JWT's `exp` claim for client-side warning only; the server still verifies it. */
export function tokenExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null;
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(window.atob(normalized)) as { exp?: unknown };
    return typeof decoded.exp === "number" && Number.isFinite(decoded.exp)
      ? decoded.exp * 1000
      : null;
  } catch {
    return null;
  }
}

/**
 * Idle warning/expiry plus the refresh token's absolute JWT deadline. Refresh
 * rotation currently extends that deadline, so a separate absolute family
 * lifetime must still be enforced server-side (tracked in the E1 result doc).
 */
export function sessionState({
  refreshToken,
  lastActivity = Date.now(),
  now = Date.now(),
  remembered = false,
}: SessionStateInput): SessionState {
  if (!refreshToken) return "expired";

  const idleMs = remembered ? 12 * 60 * 60 * 1000 : 30 * 60 * 1000;
  const warningMs = remembered ? 5 * 60 * 1000 : 2 * 60 * 1000;
  const refreshExpiry = tokenExpiryMs(refreshToken);
  const deadline = Math.min(
    lastActivity + idleMs,
    refreshExpiry ?? Number.POSITIVE_INFINITY,
  );

  if (now >= deadline) return "expired";
  if (now >= deadline - warningMs) return "warning";
  return "active";
}
