/** Pure route decision for the new mobile POS auth guard. */

export type SessionStatus = "loading" | "ready";
export type RouteDecision = "loading" | "connect" | "login" | "app";

export interface GuardInput {
  status: SessionStatus;
  configured: boolean;
  authenticated: boolean;
}

export function decideRoute(input: GuardInput): RouteDecision {
  if (input.status !== "ready") return "loading";
  if (!input.configured) return "connect";
  return input.authenticated ? "app" : "login";
}

export function canEnterApp(input: GuardInput): boolean {
  return decideRoute(input) === "app";
}

/** Route targets used by the redirect gate in the root layout. */
export const ROUTES = {
  connect: "/connect",
  login: "/login",
  app: "/dashboard",
} as const;

export const APP_ROUTES = [
  "/dashboard",
  "/pos",
  "/orders",
  "/products",
  "/cart",
  "/profile",
  "/tables",
  "/kitchen",
  "/customers",
  "/inventory",
  "/reports",
  "/shift",
  "/settings",
  "/checkout",
] as const;

export function decisionTarget(decision: RouteDecision): string {
  if (decision === "connect") return ROUTES.connect;
  if (decision === "login") return ROUTES.login;
  if (decision === "app") return ROUTES.app;
  return "";
}
