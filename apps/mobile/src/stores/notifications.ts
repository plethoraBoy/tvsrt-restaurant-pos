import { createUuid } from "@restaurant-pos/business-logic";
import { create } from "zustand";
import { readJson, writeJson } from "@/lib/storage";

const STORAGE_KEY = "pos.notifications.v1";

export type NotificationKind = "order" | "payment" | "sync" | "stock" | "info";

export type NotificationParam =
  | string
  | number
  | { key: string; params?: Record<string, NotificationParam> };

export type NotificationTextPart =
  | { key: string; params?: Record<string, NotificationParam> }
  | { text: string };

/**
 * Notifications persist translation keys and params, never a locale-locked text
 * snapshot. `title`/`body` remain optional only for notifications persisted by
 * earlier app versions.
 */
export interface AppNotification {
  id: string;
  titleKey?: string;
  titleParams?: Record<string, NotificationParam>;
  bodyKey?: string;
  bodyParams?: Record<string, NotificationParam>;
  bodySegments?: NotificationTextPart[];
  title?: string;
  body?: string;
  kind: NotificationKind;
  createdAt: string;
  read: boolean;
}

interface NotificationState {
  items: AppNotification[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  add: (input: Omit<AppNotification, "id" | "createdAt" | "read">) => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  clear: () => Promise<void>;
}

export const useNotificationStore = create<NotificationState>((set, get) => {
  const persist = () => void writeJson(STORAGE_KEY, get().items);

  return {
    items: [],
    hydrated: false,
    hydrate: async () => {
      const items = await readJson<AppNotification[]>(STORAGE_KEY, []);
      set({ items, hydrated: true });
    },
    add: async (input) => {
      const item: AppNotification = {
        ...input,
        id: createUuid(),
        createdAt: new Date().toISOString(),
        read: false,
      };
      set({ items: [item, ...get().items].slice(0, 100) });
      persist();
    },
    markRead: async (id) => {
      set({
        items: get().items.map((item) => (item.id === id ? { ...item, read: true } : item)),
      });
      persist();
    },
    markAllRead: async () => {
      set({ items: get().items.map((item) => ({ ...item, read: true })) });
      persist();
    },
    clear: async () => {
      set({ items: [] });
      persist();
    },
  };
});
