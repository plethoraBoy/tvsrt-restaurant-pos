import type { QueryClient } from "@tanstack/react-query";
import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { performLogout } from "@/components/auth/logout";
import {
  getRememberMe,
  resolveLandingRoute,
  sessionState,
  setRememberMe,
} from "@/components/auth/session";
import { socket } from "@/lib/socket";
import { useAuthStore } from "@/store/authStore";

function tokenExpiringIn(expiryMs: number): string {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(expiryMs / 1000) })).toString("base64url");
  return `header.${payload}.signature`;
}

describe("E1 web login and session helpers", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("selects a role-preferred route only when its permission is effective", () => {
    expect(
      resolveLandingRoute({ role: "Cashier", permissions: ["dashboard.view", "orders.view"] }),
    ).toBe("/pos");
    expect(
      resolveLandingRoute({ role: "Cashier", permissions: ["dashboard.view"] }),
    ).toBe("/");
    expect(
      resolveLandingRoute({ role: "Unknown Role", permissions: ["kitchen.view"] }),
    ).toBe("/kitchen");
    expect(resolveLandingRoute({ role: "Cashier", permissions: [] })).toBeNull();
    expect(
      resolveLandingRoute({ role: "Auditor", permissions: ["audit.view"] }),
    ).toBe("/");
  });

  it("stores the remember-me preference", () => {
    expect(getRememberMe()).toBe(false);
    setRememberMe(true);
    expect(getRememberMe()).toBe(true);
    setRememberMe(false);
    expect(getRememberMe()).toBe(false);
  });

  it("warns before idle or refresh expiry and expires at either deadline", () => {
    const now = 1_800_000_000_000;
    const expiry = now + 60 * 60 * 1000;
    const token = tokenExpiringIn(expiry);

    expect(sessionState({ refreshToken: token, lastActivity: now, now, remembered: false })).toBe(
      "active",
    );
    expect(
      sessionState({
        refreshToken: token,
        lastActivity: now,
        now: now + 29 * 60 * 1000,
        remembered: false,
      }),
    ).toBe("warning");
    expect(
      sessionState({
        refreshToken: token,
        lastActivity: now,
        now: now + 31 * 60 * 1000,
        remembered: false,
      }),
    ).toBe("expired");
    expect(
      sessionState({ refreshToken: token, lastActivity: expiry, now: expiry, remembered: true }),
    ).toBe("expired");
    expect(sessionState({ refreshToken: null, lastActivity: now, now })).toBe("expired");
  });

  it("uses a longer idle window when remember me is selected", () => {
    const now = 1_800_000_000_000;
    const token = tokenExpiringIn(now + 24 * 60 * 60 * 1000);
    expect(
      sessionState({
        refreshToken: token,
        lastActivity: now,
        now: now + 29 * 60 * 1000,
        remembered: true,
      }),
    ).toBe("active");
  });

  it("revokes the refresh family, disconnects realtime, and clears local auth and query cache", async () => {
    const post = vi.spyOn(axios, "post").mockResolvedValue({ data: { success: true } });
    const disconnect = vi.spyOn(socket, "disconnect").mockImplementation(() => socket);
    const clear = vi.fn();
    const queryClient = { clear } as unknown as QueryClient;

    useAuthStore.getState().setAuth(
      {
        id: "u1",
        name: "E1 User",
        email: "e1@pos.test",
        role: "Cashier",
        permissions: ["orders.view"],
      },
      "access-token",
      "refresh-token",
    );

    await performLogout(queryClient);

    expect(post).toHaveBeenCalledWith(
      "/api/auth/logout",
      { refreshToken: "refresh-token" },
      { timeout: 5000 },
    );
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().user).toBeNull();
    expect(localStorage.getItem("accessToken")).toBeNull();
    expect(localStorage.getItem("refreshToken")).toBeNull();
  });

  it("still clears local state when server revocation is unavailable", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(new Error("offline"));
    vi.spyOn(socket, "disconnect").mockImplementation(() => socket);

    useAuthStore.getState().setAuth(
      {
        id: "u2",
        name: "Offline User",
        email: "offline@pos.test",
        role: "Waiter",
        permissions: ["orders.view"],
      },
      "access-token",
      "refresh-token",
    );

    await performLogout();

    expect(useAuthStore.getState().user).toBeNull();
    expect(localStorage.getItem("refreshToken")).toBeNull();
  });
});
