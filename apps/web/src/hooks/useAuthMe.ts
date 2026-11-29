"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api";
import { queryKeys, queryPolicy } from "@/lib/query/keys";
import { useAuthStore, type AuthUser } from "@/store/authStore";

interface AuthMeResponse {
  user: AuthUser & { branchId?: string | null; branchName?: string | null };
}

type AuthMeUser = AuthMeResponse["user"];

// React Query v5 may invoke queryFn twice during the first observer mount.
// Coalesce those calls into one network request per access token.
let authMeInFlight: { token: string | null; promise: Promise<AuthMeUser> } | null = null;

export function requestAuthMe(): Promise<AuthMeUser> {
  const token = useAuthStore.getState().accessToken;
  if (authMeInFlight?.token === token) return authMeInFlight.promise;

  const promise = api.get<AuthMeResponse>("/auth/me").then(({ data }) => data.user);
  authMeInFlight = { token, promise };
  void promise
    .finally(() => {
      if (authMeInFlight?.promise === promise) authMeInFlight = null;
    })
    .catch(() => undefined);
  return promise;
}

/**
 * Replaces the `/auth/me` useEffect in the (app) layout with a cached query.
 * Tokens remain the only auth data owned by the store; the user payload is a
 * server cache until Phase 4 completes the store-boundary cleanup.
 */
export function useAuthMe() {
  const userId = useAuthStore((state) => state.user?.id);
  const updateUser = useAuthStore((state) => state.updateUser);

  const query = useQuery({
    queryKey: queryKeys.auth.me(),
    queryFn: requestAuthMe,
    enabled: Boolean(userId),
    // A session-scoped identity lookup must run once per mount, not again when
    // the observer subscribes. A full page reload still creates a new client.
    refetchOnMount: false,
    staleTime: queryPolicy.auth.staleTime,
    refetchOnWindowFocus: queryPolicy.auth.refetchOnWindowFocus,
    refetchOnReconnect: queryPolicy.auth.refetchOnReconnect,
  });

  useEffect(() => {
    const user = query.data;
    if (!user) return;
    updateUser({
      ...user,
      branchId: user.branchId ?? undefined,
      branchName: user.branchName ?? undefined,
    });
  }, [query.data, updateUser]);

  return query;
}
