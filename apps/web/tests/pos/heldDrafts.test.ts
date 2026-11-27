import {
  EMPTY_CHARGES,
  buildCartLine,
  normalizeMenuItem,
} from "@restaurant-pos/pos-core";
import type { TaxRule } from "@restaurant-pos/types";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  closeHeldDraftStore,
  createHeldDraft,
  deleteHeldDraft,
  getHeldDraft,
  listHeldDrafts,
  resetHeldDraftStoreForTests,
  updateHeldDraft,
} from "@/lib/pos/heldDrafts";
import type { PosCartSnapshot } from "@/store/cartStore";

const TAX_RULE: TaxRule = {
  cgstRate: 9,
  sgstRate: 9,
  igstRate: 18,
  mode: "EXCLUSIVE",
  interState: false,
};

const ITEM = normalizeMenuItem(
  {
    id: "item-1",
    categoryId: "cat-1",
    name: "Masala Dosa",
    price: 120.5,
    taxRate: 18,
    isVeg: true,
    available: true,
    variants: [{ id: "large", name: "Large", priceDelta: 10 }],
    addonGroups: [
      {
        id: "extras",
        name: "Extras",
        addons: [{ id: "chutney", name: "Extra chutney", price: 5.5 }],
      },
    ],
  },
  TAX_RULE,
);

const SNAPSHOT: PosCartSnapshot = {
  lines: [
    buildCartLine(ITEM, {
      variantId: "large",
      addonIds: ["chutney"],
      quantity: 2,
      notes: "Extra crispy",
    }),
  ],
  notes: "Serve hot",
  orderType: "DINE_IN",
  tableId: "table-1",
  charges: { ...EMPTY_CHARGES },
};

beforeEach(async () => {
  await resetHeldDraftStoreForTests();
});

afterAll(async () => {
  await resetHeldDraftStoreForTests();
});

describe("durable held drafts", () => {
  it("keeps a stable id and idempotency key across resume and reopen", async () => {
    const created = await createHeldDraft({ snapshot: SNAPSHOT });

    expect(created.status).toBe("held");
    expect(created.id).not.toBe(created.idempotencyKey);
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(created.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/i);

    const resumed = await updateHeldDraft(created.id, { status: "active" });

    expect(resumed?.id).toBe(created.id);
    expect(resumed?.idempotencyKey).toBe(created.idempotencyKey);
    expect(resumed?.status).toBe("active");
    expect(resumed?.snapshot).toEqual(SNAPSHOT);

    // Closing the facade simulates a page reload; records stay in IndexedDB.
    await closeHeldDraftStore();
    const reopened = await getHeldDraft(created.id);

    expect(reopened).toEqual(resumed);
  });

  it("stores multiple drafts and removes only the requested one", async () => {
    const first = await createHeldDraft({ snapshot: SNAPSHOT });
    const second = await createHeldDraft({
      snapshot: { ...SNAPSHOT, notes: "Second order", tableId: undefined },
    });

    const listed = await listHeldDrafts();
    expect(listed.map((draft) => draft.id).sort()).toEqual([first.id, second.id].sort());

    await deleteHeldDraft(first.id);

    expect(await getHeldDraft(first.id)).toBeUndefined();
    expect((await listHeldDrafts()).map((draft) => draft.id)).toEqual([second.id]);
  });

  it("does not mutate the original idempotency key when a draft is updated", async () => {
    const created = await createHeldDraft({ snapshot: SNAPSHOT, idempotencyKey: "fixed-key" });

    const updated = await updateHeldDraft(created.id, {
      snapshot: { ...SNAPSHOT, notes: "Changed after hold" },
      status: "active",
    });

    expect(updated?.idempotencyKey).toBe("fixed-key");
    expect(updated?.snapshot.notes).toBe("Changed after hold");
  });
});
