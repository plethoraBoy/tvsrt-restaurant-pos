"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { performLogout } from "./logout";
import { getRememberMe, sessionState, type SessionState } from "./session";

export interface SessionGuardOptions {
  enabled?: boolean;
  intervalMs?: number;
  onWarning?: () => void;
  onExpired?: () => void;
}

/**
 * Shared warning/automatic-logout timer for protected surfaces. Mount it once
 * in the authenticated app shell; E1 cannot edit that shell, so integration is
 * recorded as a residual action in docs/enterprise/E1_AUTH_RESULT.md.
 */
export function useSessionGuard({
  enabled = true,
  intervalMs = 15_000,
  onWarning,
  onExpired,
}: SessionGuardOptions = {}) {
  const [state, setState] = useState<SessionState>("active");
  const lastActivity = useRef<number | null>(null);
  const previousState = useRef<SessionState>("active");
  const expiredHandled = useRef(false);

  const markActivity = useCallback(() => {
    lastActivity.current = Date.now();
  }, []);

  useEffect(() => {
    if (!enabled) return;
    lastActivity.current ??= Date.now();
    const activityEvents: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "focus"];
    for (const event of activityEvents) window.addEventListener(event, markActivity);

    const check = async () => {
      try {
        const next = sessionState({
          refreshToken: useAuthStore.getState().refreshToken,
          lastActivity: lastActivity.current ?? Date.now(),
          remembered: getRememberMe(),
        });
        setState(next);
        if (next === "warning" && previousState.current !== "warning") onWarning?.();
        if (next === "expired" && !expiredHandled.current) {
          expiredHandled.current = true;
          await performLogout();
          onExpired?.();
        }
        previousState.current = next;
      } catch {
        // A session timer must never produce an unhandled rejection.
      }
    };

    void check();
    const timer = window.setInterval(() => void check(), intervalMs);
    return () => {
      window.clearInterval(timer);
      for (const event of activityEvents) window.removeEventListener(event, markActivity);
    };
  }, [enabled, intervalMs, markActivity, onExpired, onWarning]);

  return { state, markActivity };
}
