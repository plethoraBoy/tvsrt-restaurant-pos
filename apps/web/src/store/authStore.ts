import { create } from "zustand";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  role: string;
  branchId?: string;
  branchName?: string;
  /** Effective permissions returned by /api/auth/login and /api/auth/me. */
  permissions?: string[];
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  setAuth: (user: AuthUser, at: string, rt: string) => void;
  setTokens: (at: string, rt: string) => void;
  updateUser: (user: AuthUser) => void;
  logout: () => void;
  reset: () => void;
}

function readStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem("user") || "null") as AuthUser | null;
  } catch {
    return null;
  }
}

/**
 * Tokens live in memory only. Any legacy localStorage tokens are adopted once
 * and immediately erased so existing sessions are not dropped abruptly.
 */
function takeLegacyTokens(): { accessToken: string | null; refreshToken: string | null } {
  if (typeof window === "undefined") return { accessToken: null, refreshToken: null };
  try {
    const accessToken = localStorage.getItem("accessToken");
    const refreshToken = localStorage.getItem("refreshToken");
    if (accessToken || refreshToken) {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
    }
    return { accessToken, refreshToken };
  } catch {
    return { accessToken: null, refreshToken: null };
  }
}

const legacyTokens = takeLegacyTokens();

export const useAuthStore = create<AuthState>((set) => ({
  user: readStoredUser(),
  accessToken: legacyTokens.accessToken,
  refreshToken: legacyTokens.refreshToken,
  setAuth: (user, at, rt) => {
    localStorage.setItem("user", JSON.stringify(user));
    set({ user, accessToken: at, refreshToken: rt });
  },
  setTokens: (at, rt) => {
    set({ accessToken: at, refreshToken: rt });
  },
  updateUser: (user) => {
    localStorage.setItem("user", JSON.stringify(user));
    set({ user });
  },
  logout: () => {
    localStorage.removeItem("user");
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    set({ user: null, accessToken: null, refreshToken: null });
  },
  reset: () => {
    useAuthStore.getState().logout();
  },
}));
