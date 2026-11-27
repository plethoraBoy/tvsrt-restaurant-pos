import { buildCartLine, normalizeMenuItem } from "@restaurant-pos/pos-core";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_TAX_RULE, useCartStore } from "@/store/cartStore";

const STORAGE_KEY = "pos_cart_v2";

const ITEM = normalizeMenuItem(
  {
    id: "item-1",
    categoryId: "cat-1",
    name: "Dosa",
    price: 120,
    taxRate: 5,
    isVeg: true,
    available: true,
  },
  DEFAULT_TAX_RULE,
);

describe("POS cart idempotency", () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    useCartStore.setState({ hydrated: false, idempotencyKey: undefined });
    useCartStore.getState().hydrate();
  });

  it("persists an idempotency key so retries reuse the same order attempt", () => {
    useCartStore.getState().setIdempotencyKey("stable-key");

    expect(useCartStore.getState().idempotencyKey).toBe("stable-key");
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    expect(persisted.idempotencyKey).toBe("stable-key");

    useCartStore.setState({ hydrated: false });
    useCartStore.getState().hydrate();
    expect(useCartStore.getState().idempotencyKey).toBe("stable-key");
  });

  it("invalidates the key whenever the cart contents change", () => {
    useCartStore.getState().setIdempotencyKey("stable-key");
    useCartStore.getState().setNotes("Updated notes");
    expect(useCartStore.getState().idempotencyKey).toBeUndefined();

    useCartStore.getState().setIdempotencyKey("stable-key-2");
    useCartStore.getState().setCharge("serviceChargeMinor", 500);
    expect(useCartStore.getState().idempotencyKey).toBeUndefined();
  });

  it("keeps the key inside a held draft across resume", () => {
    useCartStore.setState({ lines: [buildCartLine(ITEM, { addonIds: [], quantity: 1 })] });
    useCartStore.getState().setIdempotencyKey("held-key");
    expect(useCartStore.getState().hold()).toBe(true);
    expect(useCartStore.getState().idempotencyKey).toBeUndefined();
    expect(useCartStore.getState().resume()).toBe(true);
    expect(useCartStore.getState().idempotencyKey).toBe("held-key");
  });
});
