import { usePathname, useRouter } from "expo-router";
import { useEffect, type ReactNode } from "react";
import { useSessionStore } from "@/store/session";
import { useAutoReconnect } from "@/features/connection/useAutoReconnect";
import { APP_ROUTES, decisionTarget, decideRoute, type SessionStatus } from "./guard";

function routeCategory(pathname: string): "root" | "connect" | "login" | "app" | "other" {
  if (pathname === "/") return "root";
  if (pathname === "/connect") return "connect";
  if (pathname === "/login") return "login";
  if ((APP_ROUTES as readonly string[]).includes(pathname)) return "app";
  return "other";
}

/**
 * Hydrates the secure session and keeps onboarding/app routes in sync with it.
 * Legacy routes are left alone so existing screens remain untouched.
 */
export function SessionBootstrap({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useSessionStore((state) => state.status);
  const configured = useSessionStore((state) => state.configured);
  const authenticated = useSessionStore((state) => state.authenticated);
  const hydrate = useSessionStore((state) => state.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useAutoReconnect();

  const decision = decideRoute({ status: status as SessionStatus, configured, authenticated });
  const expected = decision === "loading" ? "" : decisionTarget(decision);
  const expectedCategory = decision === "connect" ? "connect" : decision === "login" ? "login" : "app";

  useEffect(() => {
    if (!expected) return;
    const category = routeCategory(pathname);
    if (category === "other" || category === expectedCategory) return;
    router.replace(expected);
  }, [expected, expectedCategory, pathname, router]);

  // The root index is now a session-aware redirect, so no route needs to be
  // suppressed; hiding the navigator here made Expo Router report an
  // "Unmatched Route" for skyview-pos:/// on a fresh launch.
  return <>{children}</>;
}
