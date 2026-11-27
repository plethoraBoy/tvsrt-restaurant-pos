/**
 * Sell-only UI state. Cart lines, quantities, hold/resume and bill discounts
 * stay in the existing Zustand cart store (`src/stores/cart`); this store holds
 * the new screen's per-line discount overrides, server totals and sheet state.
 * All amounts are integer minor units.
 */

import { create } from "zustand";
import type { SellServerTotals } from "./cart";

export interface SellUiState {
  /** Discounts keyed by stable cart line key, in integer minor units. */
  lineDiscounts: Readonly<Record<string, number>>;
  serverTotals: SellServerTotals | null;
  /** ISO timestamp used for the next incremental /menu-items refresh. */
  lastSyncedAt: string | null;
  cartOpen: boolean;
  scannerOpen: boolean;
  /** Line key pending a destructive remove confirmation. */
  pendingRemoveKey: string | null;
  setLineDiscount: (key: string, minor: number) => void;
  clearLineDiscount: (key: string) => void;
  setServerTotals: (totals: SellServerTotals | null) => void;
  setLastSyncedAt: (iso: string | null) => void;
  setCartOpen: (open: boolean) => void;
  setScannerOpen: (open: boolean) => void;
  setPendingRemoveKey: (key: string | null) => void;
  reset: () => void;
}

const INITIAL = {
  lineDiscounts: {} as Readonly<Record<string, number>>,
  serverTotals: null as SellServerTotals | null,
  lastSyncedAt: null as string | null,
  cartOpen: false,
  scannerOpen: false,
  pendingRemoveKey: null as string | null,
};

export const useSellUiStore = create<SellUiState>((set) => ({
  ...INITIAL,
  setLineDiscount: (key, minor) =>
    set((state) => ({
      lineDiscounts: { ...state.lineDiscounts, [key]: Math.max(0, Math.round(minor)) },
    })),
  clearLineDiscount: (key) =>
    set((state) => {
      const next = { ...state.lineDiscounts };
      delete next[key];
      return { lineDiscounts: next };
    }),
  setServerTotals: (serverTotals) => set({ serverTotals }),
  setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
  setCartOpen: (cartOpen) => set({ cartOpen }),
  setScannerOpen: (scannerOpen) => set({ scannerOpen }),
  setPendingRemoveKey: (pendingRemoveKey) => set({ pendingRemoveKey }),
  reset: () => set({ ...INITIAL }),
}));
