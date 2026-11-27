import { API_ROUTES } from "@restaurant-pos/configuration";
import { loginSchema } from "@restaurant-pos/validation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PERMISSION_CACHE_KEY } from "@/lib/access";
import { api, onBackendChange, setUnauthorizedHandler } from "@/lib/api";
import { isSameBackendOrigin } from "@/lib/backendPolicy";
import { reportBootFailure } from "@/lib/bootSafety";
import { removeKey, writeJson } from "@/lib/storage";
import { writeOfflineSession } from "@/lib/offlineSession";
import {
  clearTokensAsync,
  hasTokens,
  persistTokensAsync,
  secureTokenStorage,
} from "@/lib/secureTokenStorage";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  role: string;
  permissions?: string[];
  branchId?: string | null;
  branchName?: string | null;
}

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt?: string;
  user: AuthUser;
}

interface AuthContextValue {
  authenticated: boolean;
  offlineAccess: boolean;
  /** True once the initial /auth/me restoration attempt has settled. */
  sessionReady: boolean;
  user: AuthUser | null;
  signIn: (identifier: string, password: string) => Promise<void>;
  signInOffline: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Re-fetch /auth/me so role and permission changes take effect without a reinstall. */
  refreshSession: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isGrantList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

async function cachePermissions(user: AuthUser | null | undefined): Promise<void> {
  // Only server-issued grants are cacheable. This powers fail-closed offline mode.
  if (isGrantList(user?.permissions)) await writeJson(PERMISSION_CACHE_KEY, user?.permissions);
}

async function clearPermissionCache(): Promise<void> {
  await removeKey(PERMISSION_CACHE_KEY);
}

export function AuthProvider({
  children,
  initialOfflineAccess = false,
}: {
  children: ReactNode;
  initialOfflineAccess?: boolean;
}) {
  const queryClient = useQueryClient();
  const [authenticated, setAuthenticated] = useState(() => hasTokens() || initialOfflineAccess);
  const [offlineAccess, setOfflineAccess] = useState(initialOfflineAccess);
  const [sessionReady, setSessionReady] = useState(() => !hasTokens() || initialOfflineAccess);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      // 401 after a failed refresh is definitive: remove stored tokens too, so
      // a restart cannot bounce straight back into a dead session.
      void clearTokensAsync().catch((error) => reportBootFailure("clear tokens after 401", error));
      void clearPermissionCache().catch((error) => reportBootFailure("clear grants after 401", error));
      setAuthenticated(false);
      setUser(null);
      setSessionReady(true);
      void writeOfflineSession(false);
      queryClient.clear();
    });
    return () => {
      setUnauthorizedHandler(() => undefined);
    };
  }, [queryClient]);

  // Tokens and grants belong to the backend that issued them. Switching origins
  // invalidates both, so the next screen is always a fresh login.
  useEffect(
    () =>
      onBackendChange((nextUrl, previousUrl) => {
        if (isSameBackendOrigin(previousUrl, nextUrl)) return;
        void (async () => {
          try {
            await clearTokensAsync();
            await clearPermissionCache();
            await writeOfflineSession(false);
          } catch (error) {
            reportBootFailure("clear session after backend change", error);
          } finally {
            setAuthenticated(false);
            setUser(null);
            setOfflineAccess(false);
            setSessionReady(true);
            queryClient.clear();
          }
        })();
      }),
    [queryClient],
  );

  /** `/auth/me` is authoritative for the current role/permission snapshot. */
  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    await Promise.resolve(); // Keep all state updates asynchronous for React.
    if (!hasTokens()) {
      setUser(null);
      setSessionReady(true);
      return null;
    }
    try {
      const result = await api.get<{ user: AuthUser }>(API_ROUTES.auth.me);
      const fresh = result?.user ?? null;
      setUser(fresh);
      await cachePermissions(fresh);
      return fresh;
    } catch {
      // A transient outage must not invalidate an otherwise valid session.
      return null;
    } finally {
      setSessionReady(true);
    }
  }, []);

  // Restore the profile for an existing session without blocking navigation.
  // ApiClient handles access-token refresh on this request.
  useEffect(() => {
    if (!hasTokens() || initialOfflineAccess) return;
    let active = true;
    void (async () => {
      try {
        const result = await api.get<{ user: AuthUser }>(API_ROUTES.auth.me);
        if (active && result?.user) {
          setUser(result.user);
          await cachePermissions(result.user);
        }
      } catch {
        // A transient outage must not invalidate an otherwise valid session.
      } finally {
        if (active) setSessionReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialOfflineAccess]);

  const value = useMemo<AuthContextValue>(
    () => ({
      authenticated,
      offlineAccess,
      sessionReady,
      user,
      refreshSession,
      signIn: async (identifier, password) => {
        const normalizedIdentifier = identifier.trim().toLowerCase();
        const body = normalizedIdentifier.includes("@")
          ? { email: normalizedIdentifier, password }
          : { identifier: normalizedIdentifier, password };
        const parsed = loginSchema.safeParse(body);
        if (!parsed.success) {
          throw new Error(parsed.error.issues[0]?.message ?? "auth.invalid");
        }
        const result = await api.post<LoginResponse>(API_ROUTES.auth.login, parsed.data, {
          skipAuth: true,
        });
        try {
          await persistTokensAsync({
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
            expiresAt: result.expiresAt,
          });
        } catch {
          // Never report success when the restored session would be lost.
          throw new Error("auth.storageUnavailable");
        }
        await cachePermissions(result.user);
        setUser(result.user ?? null);
        setOfflineAccess(false);
        setSessionReady(true);
        void writeOfflineSession(false);
        setAuthenticated(true);
      },
      signInOffline: async () => {
        setOfflineAccess(true);
        setSessionReady(true);
        setAuthenticated(true);
        await writeOfflineSession(true);
      },
      signOut: async () => {
        const refreshToken = secureTokenStorage.getTokens()?.refreshToken;
        if (refreshToken) {
          try {
            await api.post(
              API_ROUTES.auth.logout,
              { refreshToken },
              { retryOnUnauthorized: false, timeoutMs: 5000 },
            );
          } catch {
            // Clear the local session even when the server is unreachable.
          }
        }
        await clearTokensAsync();
        await clearPermissionCache();
        setUser(null);
        setAuthenticated(false);
        setOfflineAccess(false);
        setSessionReady(true);
        await writeOfflineSession(false);
        queryClient.clear();
      },
    }),
    [authenticated, offlineAccess, sessionReady, user, queryClient, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
