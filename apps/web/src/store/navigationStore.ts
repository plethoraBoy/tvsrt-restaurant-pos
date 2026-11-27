import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";

export const NAVIGATION_STATE_STORAGE_KEY = "pos_navigation_v1";

export const NAV_LAYOUTS = [
  "standard",
  "compact",
  "floating",
  "expanded",
  "horizontal",
  "topDropdown",
] as const;
export const MOBILE_NAV_MODES = ["drawer", "bottom"] as const;
export const NAV_SURFACES = ["solid", "transparent"] as const;

export type NavLayout = (typeof NAV_LAYOUTS)[number];
export type MobileNavMode = (typeof MOBILE_NAV_MODES)[number];
export type NavSurface = (typeof NAV_SURFACES)[number];

export interface NavigationState {
  hydrated: boolean;
  collapsed: boolean;
  expanded: Record<string, boolean>;
  layout: NavLayout;
  mobileMode: MobileNavMode;
  surface: NavSurface;
  favorites: string[];
  pinned: string[];
  recent: string[];
  hydrate: () => void;
  setCollapsed: (collapsed: boolean) => void;
  toggleSection: (section: string) => void;
  expandAll: (sections: readonly string[]) => void;
  setLayout: (layout: NavLayout) => void;
  setMobileMode: (mode: MobileNavMode) => void;
  setSurface: (surface: NavSurface) => void;
  toggleFavorite: (id: string) => void;
  togglePinned: (id: string) => void;
  recordVisit: (id: string) => void;
  resetPersonal: () => void;
  reset: () => void;
}

interface PersistedState {
  collapsed: boolean;
  expanded: Record<string, boolean>;
  layout: NavLayout;
  mobileMode: MobileNavMode;
  surface: NavSurface;
  favorites: string[];
  pinned: string[];
  recent: string[];
}

const DEFAULT_STATE: PersistedState = {
  collapsed: false,
  expanded: {},
  layout: "standard",
  mobileMode: "bottom",
  surface: "solid",
  favorites: [],
  pinned: [],
  recent: [],
};

const MAX_RECENT = 8;
const MAX_PERSONAL = 12;
const STORAGE_VERSION = 1;

/** Preserves the existing raw JSON shape so saved preferences survive migration. */
const rawNavStorage: PersistStorage<PersistedState> = {
  getItem: (name) => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(name);
      return raw
        ? { state: readPersistedState(JSON.parse(raw) as unknown), version: STORAGE_VERSION }
        : null;
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(name, JSON.stringify(value.state));
    } catch {
      // Private browsing or quota must never break navigation.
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function uniqueStrings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !item || seen.has(item)) continue;
    seen.add(item);
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}

function readPersistedState(parsed: unknown): PersistedState {
  if (!isRecord(parsed)) return DEFAULT_STATE;
    const expanded: Record<string, boolean> = {};
    if (isRecord(parsed.expanded)) {
      for (const [key, value] of Object.entries(parsed.expanded)) {
        if (typeof value === "boolean") expanded[key] = value;
      }
    }
    return {
      collapsed: typeof parsed.collapsed === "boolean" ? parsed.collapsed : false,
      expanded,
      layout: NAV_LAYOUTS.includes(parsed.layout as NavLayout)
        ? (parsed.layout as NavLayout)
        : "standard",
      mobileMode: MOBILE_NAV_MODES.includes(parsed.mobileMode as MobileNavMode)
        ? (parsed.mobileMode as MobileNavMode)
        : "bottom",
      surface: NAV_SURFACES.includes(parsed.surface as NavSurface)
        ? (parsed.surface as NavSurface)
        : "solid",
      favorites: uniqueStrings(parsed.favorites, MAX_PERSONAL),
      pinned: uniqueStrings(parsed.pinned, MAX_PERSONAL),
      recent: uniqueStrings(parsed.recent, MAX_RECENT),
    };
}

function toggleId(items: string[], id: string): string[] {
  return items.includes(id) ? items.filter((item) => item !== id) : [...items, id].slice(-MAX_PERSONAL);
}

/** Shared, persisted shell preferences. Backend permissions still govern access. */
export const useNavigationStore = create<NavigationState>()(
  persist(
    (set, get) => ({
  ...DEFAULT_STATE,
  hydrated: false,
  hydrate: () => {
    void useNavigationStore.persist.rehydrate().then(() => set({ hydrated: true }));
  },
  setCollapsed: (collapsed) => {
    set({ collapsed });
  },
  toggleSection: (section) => {
    const current = get().expanded;
    set({ expanded: { ...current, [section]: current[section] === false } });
  },
  expandAll: (sections) => {
    const expanded: Record<string, boolean> = {};
    for (const section of sections) expanded[section] = true;
    set({ expanded });
  },
  setLayout: (layout) => {
    set({ layout, collapsed: layout === "compact" });
  },
  setMobileMode: (mobileMode) => {
    set({ mobileMode });
  },
  setSurface: (surface) => {
    set({ surface });
  },
  toggleFavorite: (id) => {
    set({ favorites: toggleId(get().favorites, id) });
  },
  togglePinned: (id) => {
    set({ pinned: toggleId(get().pinned, id) });
  },
  recordVisit: (id) => {
    set({ recent: [id, ...get().recent.filter((item) => item !== id)].slice(0, MAX_RECENT) });
  },
  resetPersonal: () => {
    set({ favorites: [], pinned: [], recent: [] });
  },
      reset: () => {
        useNavigationStore.persist.clearStorage();
        set({ ...DEFAULT_STATE, hydrated: get().hydrated });
      },
    }),
    {
      name: NAVIGATION_STATE_STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: rawNavStorage,
      partialize: (state) => ({
        collapsed: state.collapsed,
        expanded: state.expanded,
        layout: state.layout,
        mobileMode: state.mobileMode,
        surface: state.surface,
        favorites: state.favorites,
        pinned: state.pinned,
        recent: state.recent,
      }),
      migrate: (persisted) => readPersistedState(persisted),
      skipHydration: true,
    },
  ),
);

export function navigationStateForTests(): PersistedState {
  const state = useNavigationStore.getState();
  return {
    collapsed: state.collapsed,
    expanded: state.expanded,
    layout: state.layout,
    mobileMode: state.mobileMode,
    surface: state.surface,
    favorites: state.favorites,
    pinned: state.pinned,
    recent: state.recent,
  };
}
