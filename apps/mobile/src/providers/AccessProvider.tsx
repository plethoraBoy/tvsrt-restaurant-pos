import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { PERMISSION_CACHE_KEY, canWith } from "@/lib/access";
import { onBackendChange } from "@/lib/api";
import { isSameBackendOrigin } from "@/lib/backendPolicy";
import { reportBootFailure } from "@/lib/bootSafety";
import { readJson } from "@/lib/storage";
import { useSessionStore } from "@/store/session";
import { useAuth } from "./AuthProvider";

export type AccessFailureReason = "loading" | "no-session" | "offline-no-cache" | "no-grants" | "ready";

interface AccessContextValue {
  /** Effective grants issued by the backend. `null` means unknown — never treat as "all". */
  permissions: string[] | null;
  ready: boolean;
  reason: AccessFailureReason;
  can: (permission: string) => boolean;
  refresh: () => Promise<void>;
}

const AccessContext = createContext<AccessContextValue | null>(null);

function isGrantList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

export function AccessProvider({ children }: { children: ReactNode }) {
  const { authenticated, offlineAccess, sessionReady, user, refreshSession } = useAuth();
  // PIN login lives in the new session store. Mirror its grants into AccessProvider
  // so legacy hooks and screens see the same permissions as the paired shell.
  const sessionAuthenticated = useSessionStore((state) => state.authenticated);
  const sessionPermissions = useSessionStore((state) => state.user?.permissions ?? null);
  const [offlinePermissions, setOfflinePermissions] = useState<string[] | null>(null);
  const [offlineLoaded, setOfflineLoaded] = useState(false);

  // Offline mode only reuses grants previously issued by the backend for this
  // installation. It never invents a role or a full module list.
  useEffect(() => {
    if (!offlineAccess) return;
    let active = true;
    void (async () => {
      try {
        const cached = await readJson<unknown>(PERMISSION_CACHE_KEY, null);
        if (!active) return;
        setOfflinePermissions(isGrantList(cached) ? cached : null);
      } catch (error) {
        reportBootFailure("read cached grants", error);
        if (active) setOfflinePermissions(null);
      } finally {
        if (active) setOfflineLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [offlineAccess]);

  // Never let grants from a previous backend survive an origin switch.
  useEffect(
    () =>
      onBackendChange((nextUrl, previousUrl) => {
        if (isSameBackendOrigin(previousUrl, nextUrl)) return;
        setOfflinePermissions(null);
        setOfflineLoaded(false);
      }),
    [],
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !authenticated || offlineAccess) return;
      void refreshSession().catch(() => undefined);
    });
    return () => subscription.remove();
  }, [authenticated, offlineAccess, refreshSession]);

  const permissions = useMemo(() => {
    if (sessionAuthenticated && sessionPermissions) return sessionPermissions;
    if (!authenticated) return null;
    if (offlineAccess) return offlineLoaded ? offlinePermissions : null;
    return isGrantList(user?.permissions) ? user?.permissions ?? null : null;
  }, [
    authenticated,
    offlineAccess,
    offlineLoaded,
    offlinePermissions,
    sessionAuthenticated,
    sessionPermissions,
    user?.permissions,
  ]);

  const ready =
    sessionAuthenticated || !authenticated || (offlineAccess ? offlineLoaded : sessionReady);

  const reason: AccessFailureReason = sessionAuthenticated
    ? !permissions || permissions.length === 0
      ? "no-grants"
      : "ready"
    : !authenticated
      ? "no-session"
      : !ready
        ? "loading"
        : !permissions
          ? offlineAccess
            ? "offline-no-cache"
            : "no-grants"
          : permissions.length === 0
            ? "no-grants"
            : "ready";

  const can = useCallback((permission: string) => canWith(permissions, permission), [permissions]);

  const refresh = useCallback(async () => {
    if (offlineAccess) {
      const cached = await readJson<unknown>(PERMISSION_CACHE_KEY, null);
      setOfflinePermissions(isGrantList(cached) ? cached : null);
      setOfflineLoaded(true);
      return;
    }
    await refreshSession();
  }, [offlineAccess, refreshSession]);

  const value = useMemo<AccessContextValue>(
    () => ({ permissions, ready, reason, can, refresh }),
    [permissions, ready, reason, can, refresh],
  );

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess(): AccessContextValue {
  const value = useContext(AccessContext);
  if (!value) throw new Error("useAccess must be used inside AccessProvider");
  return value;
}
