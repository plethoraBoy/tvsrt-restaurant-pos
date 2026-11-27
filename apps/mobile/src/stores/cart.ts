import { createUuid } from "@restaurant-pos/business-logic";
import {
  EMPTY_CHARGES,
  addLine as appendLine,
  changeQuantity as adjustQuantity,
  removeLine as dropLine,
  type PosCartLine,
  type PosCharges,
} from "@restaurant-pos/pos-core";
import { STORAGE_KEYS } from "@restaurant-pos/shared";
import type { OrderType, TaxRule } from "@restaurant-pos/types";
import { create } from "zustand";
import { readJson, writeJson } from "@/lib/storage";

/** Compatibility aliases for callers that still use the old local cart types. */
export type CartLine = PosCartLine;
export type CartTaxRule = TaxRule;
export { cartLineKey } from "@restaurant-pos/pos-core";

/** Everything about a cart that survives a reload, including a parked order. */
export interface PersistedCart {
  lines: PosCartLine[];
  notes: string;
  orderType: OrderType;
  tableId?: string;
  customerId?: string;
  customerName?: string;
  charges: PosCharges;
  held: PersistedCart | null;
  /** Stable order key: survives hold/resume and failed placement for safe retries. */
  idempotencyKey?: string;
}

interface CartState extends PersistedCart {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addLine: (line: PosCartLine) => Promise<void>;
  changeQuantity: (key: string, delta: number) => Promise<void>;
  removeLine: (key: string) => Promise<void>;
  clear: () => Promise<void>;
  setNotes: (notes: string) => Promise<void>;
  setOrderType: (orderType: OrderType) => Promise<void>;
  setTableId: (tableId?: string) => Promise<void>;
  setCustomerId: (customerId?: string) => Promise<void>;
  setCustomer: (customer: { id: string; name: string } | undefined) => Promise<void>;
  setCharges: (charges: PosCharges) => Promise<void>;
  setCharge: (key: keyof PosCharges, minor: number) => Promise<void>;
  hold: () => boolean;
  resume: () => boolean;
  ensureIdempotencyKey: () => string;
}

function emptyCart(): PersistedCart {
  return {
    lines: [],
    notes: "",
    orderType: "DINE_IN",
    charges: { ...EMPTY_CHARGES },
    held: null,
  };
}

/** A held snapshot never nests another held snapshot. */
function snapshot(cart: PersistedCart): PersistedCart {
  return { ...cart, charges: { ...cart.charges }, held: null };
}

export const useCartStore = create<CartState>((set, get) => {
  const persist = () => {
    const { lines, notes, orderType, tableId, customerId, customerName, charges, held, idempotencyKey } = get();
    void writeJson<PersistedCart>(STORAGE_KEYS.cart, {
      lines,
      notes,
      orderType,
      tableId,
      customerId,
      customerName,
      charges,
      held,
      idempotencyKey,
    });
  };

  return {
    ...emptyCart(),
    hydrated: false,
    hydrate: async () => {
      const saved = await readJson<Partial<PersistedCart>>(STORAGE_KEYS.cart, {});
      set({
        ...emptyCart(),
        ...saved,
        lines: Array.isArray(saved.lines) ? saved.lines : [],
        charges: { ...EMPTY_CHARGES, ...(saved.charges ?? {}) },
        held: saved.held ? { ...saved.held, charges: { ...EMPTY_CHARGES, ...saved.held.charges }, held: null } : null,
        idempotencyKey: typeof saved.idempotencyKey === "string" && saved.idempotencyKey ? saved.idempotencyKey : undefined,
        hydrated: true,
      });
    },
    addLine: async (line) => {
      set({
        lines: appendLine(get().lines, line),
        idempotencyKey: get().idempotencyKey ?? createUuid(),
      });
      persist();
    },
    changeQuantity: async (key, delta) => {
      set({ lines: adjustQuantity(get().lines, key, delta) });
      persist();
    },
    removeLine: async (key) => {
      set({ lines: dropLine(get().lines, key) });
      persist();
    },
    clear: async () => {
      // Keep the current order type and any parked order; reset the rest.
      set({
        lines: [],
        notes: "",
        tableId: undefined,
        customerId: undefined,
        customerName: undefined,
        charges: { ...EMPTY_CHARGES },
        idempotencyKey: undefined,
      });
      persist();
    },
    setNotes: async (notes) => {
      set({ notes });
      persist();
    },
    setOrderType: async (orderType) => {
      set({ orderType });
      persist();
    },
    setTableId: async (tableId) => {
      set({ tableId });
      persist();
    },
    setCustomerId: async (customerId) => {
      set({ customerId });
      persist();
    },
    setCustomer: async (customer) => {
      set({ customerId: customer?.id, customerName: customer?.name });
      persist();
    },
    setCharges: async (charges) => {
      set({ charges: { ...charges } });
      persist();
    },
    setCharge: async (key, minor) => {
      const charges = { ...get().charges };
      if (key === "serviceChargeTaxable") {
        charges.serviceChargeTaxable = minor !== 0;
      } else {
        charges[key] = minor;
      }
      set({ charges });
      persist();
    },
    hold: () => {
      const current = get();
      if (current.lines.length === 0) return false;
      set({
        ...emptyCart(),
        orderType: current.orderType,
        held: snapshot(current),
      });
      persist();
      return true;
    },
    resume: () => {
      const held = get().held;
      if (!held) return false;
      set({
        lines: held.lines,
        notes: held.notes,
        orderType: held.orderType,
        tableId: held.tableId,
        customerId: held.customerId,
        customerName: held.customerName,
        charges: { ...EMPTY_CHARGES, ...held.charges },
        held: null,
        idempotencyKey: held.idempotencyKey ?? createUuid(),
      });
      persist();
      return true;
    },
    ensureIdempotencyKey: () => {
      const existing = get().idempotencyKey;
      if (existing) return existing;
      const next = createUuid();
      set({ idempotencyKey: next });
      persist();
      return next;
    },
  };
});
