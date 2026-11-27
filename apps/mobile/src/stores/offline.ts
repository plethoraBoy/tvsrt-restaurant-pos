import { STORAGE_KEYS } from "@restaurant-pos/shared";
import type { OfflineOperation } from "@restaurant-pos/types";
import { create } from "zustand";
import { readJson, writeJson } from "@/lib/storage";

interface OfflineState {
  operations: OfflineOperation[];
  hydrated: boolean;
  syncing: boolean;
  hydrate: () => Promise<void>;
  enqueue: (operation: OfflineOperation) => Promise<void>;
  remove: (id: string) => Promise<void>;
  patch: (id: string, patch: Partial<OfflineOperation>) => Promise<void>;
  retryFailed: () => Promise<void>;
  setSyncing: (syncing: boolean) => void;
}

export const useOfflineStore = create<OfflineState>((set, get) => {
  const persist = () => void writeJson(STORAGE_KEYS.offlineQueue, get().operations);

  return {
    operations: [],
    hydrated: false,
    syncing: false,
    hydrate: async () => {
      const operations = await readJson<OfflineOperation[]>(STORAGE_KEYS.offlineQueue, []);
      set({ operations, hydrated: true });
    },
    enqueue: async (operation) => {
      set({ operations: [...get().operations, operation] });
      persist();
    },
    remove: async (id) => {
      set({ operations: get().operations.filter((operation) => operation.id !== id) });
      persist();
    },
    patch: async (id, patch) => {
      set({
        operations: get().operations.map((operation) =>
          operation.id === id ? { ...operation, ...patch } : operation,
        ),
      });
      persist();
    },
    // Explicit, user-triggered reset. Terminal 4xx conflicts are never retried
    // automatically, but an operator can reset them to PENDING after fixing the
    // underlying data. Attempts are bounded again on the next sync.
    retryFailed: async () => {
      set({
        operations: get().operations.map((operation) =>
          operation.status === "FAILED" || operation.status === "CONFLICT"
            ? { ...operation, attempts: 0, status: "PENDING" as const, lastError: undefined }
            : operation,
        ),
      });
      persist();
    },
    setSyncing: (syncing) => set({ syncing }),
  };
});
