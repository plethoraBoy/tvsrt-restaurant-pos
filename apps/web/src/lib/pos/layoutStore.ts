import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";

export const POS_LAYOUT_STORAGE_KEY = "pos_layout_v1";
const STORAGE_VERSION = 1;

/** Preserves the existing raw string storage shape. */
const rawLayoutStorage: PersistStorage<{ mode: PosLayoutMode }> = {
  getItem: (name) => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(name);
      return raw ? { state: { mode: raw as PosLayoutMode }, version: STORAGE_VERSION } : null;
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(name, value.state.mode);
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

export type PosLayoutMode = "standard" | "touch";

interface PosLayoutState {
  mode: PosLayoutMode;
  hydrate: () => void;
  setMode: (mode: PosLayoutMode) => void;
  toggle: () => void;
  reset: () => void;
}

export const usePosLayoutStore = create<PosLayoutState>()(
  persist(
    (set, get) => ({
      mode: "standard",
      hydrate: () => {
        void usePosLayoutStore.persist.rehydrate();
      },
      setMode: (mode) => set({ mode }),
      toggle: () => {
        const next: PosLayoutMode = get().mode === "touch" ? "standard" : "touch";
        set({ mode: next });
      },
      reset: () => {
        usePosLayoutStore.persist.clearStorage();
        set({ mode: "standard" });
      },
    }),
    {
      name: POS_LAYOUT_STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: rawLayoutStorage,
      partialize: (state) => ({ mode: state.mode }),
      migrate: (persisted) => persisted as { mode: PosLayoutMode },
      skipHydration: true,
    },
  ),
);
