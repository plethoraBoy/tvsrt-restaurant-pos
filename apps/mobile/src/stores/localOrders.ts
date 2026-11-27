import type { OrderStatus } from "@restaurant-pos/types";
import { create } from "zustand";
import { readJson, writeJson } from "@/lib/storage";

const STORAGE_KEY = "pos.orders.cache.v1";

/** Compact order record kept on-device so orders remain visible while offline. */
export interface CachedOrder {
  id: string;
  orderNumber: string;
  totalMinor: number;
  status: OrderStatus;
  createdAt: string;
  tableNumber?: string;
  itemCount: number;
  synced: boolean;
}

interface LocalOrdersState {
  orders: CachedOrder[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  upsert: (order: CachedOrder) => Promise<void>;
  markSynced: (id: string) => Promise<void>;
  cacheServerOrders: (orders: CachedOrder[]) => Promise<void>;
}

export const useLocalOrdersStore = create<LocalOrdersState>((set, get) => {
  const persist = () => void writeJson(STORAGE_KEY, get().orders);

  return {
    orders: [],
    hydrated: false,
    hydrate: async () => {
      const orders = await readJson<CachedOrder[]>(STORAGE_KEY, []);
      set({ orders, hydrated: true });
    },
    upsert: async (order) => {
      const others = get().orders.filter((entry) => entry.id !== order.id);
      set({ orders: [order, ...others].slice(0, 200) });
      persist();
    },
    markSynced: async (id) => {
      set({
        orders: get().orders.map((entry) => (entry.id === id ? { ...entry, synced: true } : entry)),
      });
      persist();
    },
    cacheServerOrders: async (orders) => {
      const local = get().orders.filter((entry) => !entry.synced);
      set({ orders: [...local, ...orders].slice(0, 200) });
      persist();
    },
  };
});
