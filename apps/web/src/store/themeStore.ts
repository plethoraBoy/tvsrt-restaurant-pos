import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";

export type Theme = "light" | "dark" | "system";

type ResolvedMode = "light" | "dark";

export const THEME_MODES: readonly Theme[] = ["light", "dark", "system"];

const STORAGE_KEY = "theme";
const STORAGE_VERSION = 1;
const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** Preserves the existing raw string storage shape. */
const rawThemeStorage: PersistStorage<{ theme: Theme }> = {
  getItem: (name) => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(name);
      return raw ? { state: { theme: raw as Theme }, version: STORAGE_VERSION } : null;
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(name, value.state.theme);
    } catch {
      // Storage may be unavailable.
    }
  },
  removeItem: (name) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Ignore storage failures.
    }
  },
};

function isTheme(value: string | null | undefined): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}

export function readThemePreference(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isTheme(stored) ? stored : "light";
  } catch {
    return "light";
  }
}

/**
 * Client snapshot for the OS colour scheme. Always safe to call during SSR;
 * it falls back to light when `window.matchMedia` is unavailable.
 */
function getColorSchemeSnapshot(): ResolvedMode {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "light";
  return window.matchMedia(COLOR_SCHEME_QUERY).matches ? "dark" : "light";
}

/** Hydration-safe snapshot: SSR and the first client render agree on light. */
function getColorSchemeServerSnapshot(): ResolvedMode {
  return "light";
}

/** Stable subscription used by `useSyncExternalStore` to follow OS changes. */
function subscribeToColorScheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => undefined;
  }

  const query = window.matchMedia(COLOR_SCHEME_QUERY);
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", onStoreChange);
    return () => query.removeEventListener("change", onStoreChange);
  }

  query.addListener(onStoreChange);
  return () => query.removeListener(onStoreChange);
}

export function resolveTheme(theme: Theme): ResolvedMode {
  if (theme !== "system") return theme;
  return getColorSchemeSnapshot();
}

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(theme);
  const root = document.documentElement;
  root.setAttribute("data-theme", resolved);
  root.style.colorScheme = resolved;
}

interface ThemeState {
  theme: Theme;
  hydrate: () => void;
  setTheme: (theme: Theme) => void;
  reset: () => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: "light",
      hydrate: () => {
        void useThemeStore.persist.rehydrate().then(() => applyTheme(get().theme));
      },
      setTheme: (theme) => {
        applyTheme(theme);
        set({ theme });
      },
      reset: () => {
        get().setTheme("light");
      },
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: rawThemeStorage,
      partialize: (state) => ({ theme: state.theme }),
      migrate: (persisted) => persisted as { theme: Theme },
      skipHydration: true,
    },
  ),
);

/**
 * Single authority for light/dark/system mode. Shell controls and the theme
 * studio must both consume this hook instead of reading
 * `themeBuilder.config.appearance` or writing `data-theme` directly.
 *
 * `resolvedMode` follows OS preference changes through a stable
 * `matchMedia` subscription while remaining hydration-safe on the server.
 */
export function useThemeModeAuthority() {
  const preference = useThemeStore((state) => state.theme);
  const setPreference = useThemeStore((state) => state.setTheme);
  const systemMode = useSyncExternalStore(
    subscribeToColorScheme,
    getColorSchemeSnapshot,
    getColorSchemeServerSnapshot
  );
  const resolvedMode = preference === "system" ? systemMode : preference;

  return { preference, resolvedMode, setPreference, applyPreference: applyTheme };
}
