import { describe, expect, it } from "vitest";
import {
  buildRecipePayload,
  calculateMargin,
  calculateRecipeCost,
  recipeCost,
  recipeMargin,
  recipeRows,
} from "@/components/advanced/recipeHelpers";
import {
  buildWasteImpact,
  buildWastePayload,
  EMPTY_WASTE_FILTERS,
  matchesWasteFilters,
  wasteImpactTotal,
  wasteInventoryImpact,
} from "@/components/advanced/wasteHelpers";
import {
  DEFAULT_LOYALTY_CONFIG,
  normalizeLoyaltyConfig,
  normalizeLoyaltyFormValue,
  validateLoyaltyConfig,
} from "@/components/advanced/loyaltyHelpers";
import {
  jsonErrorLabel,
  normalizeSettingsResponse,
  parseJsonValue,
  serializeSettingValue,
} from "@/components/advanced/settingsHelpers";
import {
  getDraftKey,
  normalizePosDrafts,
  summarizeDraftPayload,
} from "@/components/advanced/draftHelpers";
import {
  buildStationPayload,
  normalizeStation,
  sortStations,
  stationErrors,
} from "@/components/advanced/stationHelpers";
import type { IngredientRecord } from "@/lib/inventory/types";
import type { RecipeRecord, WasteRecord } from "@/components/advanced/types";

const ingredients: IngredientRecord[] = [
  { id: "flour", name: "Flour", unit: "kg", minStock: 1, costPerUnit: "40.5" },
  { id: "milk", name: "Milk", unit: "l", minStock: 1, costPerUnit: 60 },
];

describe("recipe helpers", () => {
  it("calculates cost from ingredient rows and a fallback ingredient list", () => {
    const rows = [
      { ingredientId: "flour", quantity: "2", unit: "kg" },
      { ingredientId: "milk", quantity: "0.5", unit: "l", ingredient: { costPerUnit: 55 } },
      { ingredientId: "unknown", quantity: 5, unit: "kg" },
    ];
    expect(calculateRecipeCost(rows, ingredients)).toBe(108.5);
  });

  it("calculates margin as a percentage of price", () => {
    expect(calculateMargin(25, 100)).toBe(75);
    expect(calculateMargin(25, 0)).toBe(0);
    expect(calculateMargin(120, 100)).toBe(-20);
  });

  it("prefers server-computed cost and margin when supplied", () => {
    const recipe: RecipeRecord = {
      id: "r1",
      menuItemId: "m1",
      cost: "42.25",
      margin: 33.3,
      items: [{ ingredientId: "flour", quantity: 1, unit: "kg" }],
      menuItem: { price: 100 },
    };
    expect(recipeCost(recipe, ingredients)).toBe(42.25);
    expect(recipeMargin(recipe, ingredients)).toBe(33.3);
    expect(recipeRows(recipe)).toHaveLength(1);

    const { margin: _ignoredMargin, ...withoutMargin } = recipe;
    void _ignoredMargin;
    const backendRow = { ...withoutMargin, estimatedCost: "50", margin: undefined };
    expect(recipeCost(backendRow, ingredients)).toBe(50);
    expect(recipeMargin(backendRow, ingredients, 200)).toBe(75);
  });

  it("drops incomplete rows before sending a payload", () => {
    expect(
      buildRecipePayload("m1", [
        { ingredientId: "flour", quantity: 2, unit: "kg" },
        { ingredientId: "", quantity: 2, unit: "kg" },
        { ingredientId: "milk", quantity: 0, unit: "l" },
        { ingredientId: "sugar", quantity: 1, unit: "" },
      ]),
    ).toEqual({
      menuItemId: "m1",
      items: [{ ingredientId: "flour", quantity: 2, unit: "kg" }],
    });
  });
});

const wasteRecord = (overrides: Partial<WasteRecord> = {}): WasteRecord => ({
  id: "w1",
  branchId: "b1",
  ingredientId: "flour",
  quantity: "2.5",
  reason: "Spoilage",
  createdAt: "2026-01-10T10:00:00.000Z",
  ...overrides,
});

describe("waste helpers", () => {
  it("filters by branch, ingredient, reason and dates", () => {
    const record = wasteRecord();
    expect(matchesWasteFilters(record, EMPTY_WASTE_FILTERS)).toBe(true);
    expect(matchesWasteFilters(record, { ...EMPTY_WASTE_FILTERS, branchId: "b2" })).toBe(false);
    expect(matchesWasteFilters(record, { ...EMPTY_WASTE_FILTERS, ingredientId: "milk" })).toBe(false);
    expect(matchesWasteFilters(record, { ...EMPTY_WASTE_FILTERS, reason: "spoil" })).toBe(true);
    expect(matchesWasteFilters(record, { ...EMPTY_WASTE_FILTERS, from: "2026-01-11" })).toBe(false);
    expect(matchesWasteFilters(record, { ...EMPTY_WASTE_FILTERS, to: "2026-01-09" })).toBe(false);
    expect(matchesWasteFilters(record, { ...EMPTY_WASTE_FILTERS, to: "2026-01-10" })).toBe(true);
  });

  it("aggregates inventory impact by ingredient", () => {
    const rows = buildWasteImpact([
      wasteRecord(),
      wasteRecord({ id: "w2", quantity: 1, ingredient: { name: "Flour", unit: "kg" } }),
      wasteRecord({ id: "w3", ingredientId: "milk", quantity: "0.5", ingredient: { name: "Milk" } }),
    ]);
    expect(rows).toEqual([
      { ingredientId: "flour", name: "Flour", unit: "kg", quantity: 3.5 },
      { ingredientId: "milk", name: "Milk", unit: "", quantity: 0.5 },
    ]);
    expect(wasteImpactTotal(rows.map((row) => wasteRecord({ quantity: row.quantity })))).toBe(4);
  });

  it("validates the record form and defaults the inventory impact", () => {
    expect(buildWastePayload({ branchId: "", ingredientId: "i", batchId: "", quantity: "1", reason: "r" })).toBeNull();
    expect(
      buildWastePayload({ branchId: "b", ingredientId: "i", batchId: "batch-1", quantity: "0", reason: "r" }),
    ).toBeNull();
    expect(
      buildWastePayload({ branchId: "b", ingredientId: "i", batchId: "batch-1", quantity: "2", reason: "r" }),
    ).toEqual({ branchId: "b", ingredientId: "i", batchId: "batch-1", quantity: 2, reason: "r" });
    expect(wasteInventoryImpact(wasteRecord())).toBe(-2.5);
    expect(wasteInventoryImpact(wasteRecord({ inventoryImpact: "-3" }))).toBe(-3);
  });
});

describe("loyalty helpers", () => {
  it("normalizes bare and enveloped config", () => {
    expect(normalizeLoyaltyConfig({ config: { earnRate: "2", active: false } })).toEqual({
      earnRate: 2,
      redeemRate: 0,
      minRedeemPoints: 0,
      expiryDays: 0,
      active: false,
    });
    expect(normalizeLoyaltyConfig(null)).toEqual(DEFAULT_LOYALTY_CONFIG);
  });

  it("flags invalid values and normalizes form input", () => {
    const errors = validateLoyaltyConfig({ ...DEFAULT_LOYALTY_CONFIG, earnRate: 0, expiryDays: -1 });
    expect(Object.keys(errors)).toEqual(["earnRate", "expiryDays"]);
    expect(normalizeLoyaltyFormValue("earnRate", "1.25")).toBe(1.25);
    expect(normalizeLoyaltyFormValue("minRedeemPoints", "250.7")).toBe(251);
    expect(normalizeLoyaltyFormValue("active", "false")).toBe(false);
  });
});

describe("settings helpers", () => {
  it("validates JSON values", () => {
    expect(parseJsonValue('  {"a":1}  ')).toEqual({ ok: true, value: { a: 1 } });
    expect(parseJsonValue('"INR"')).toEqual({ ok: true, value: "INR" });
    expect(parseJsonValue("")).toEqual({ ok: false, error: "required" });
    expect(parseJsonValue("{oops}")).toEqual({ ok: false, error: "invalid" });
    expect(jsonErrorLabel("required", "en")).toBe("Value is required");
    expect(jsonErrorLabel("invalid", "ta")).toBe("தவறான JSON");
    expect(serializeSettingValue({ a: 1 })).toBe('{\n  "a": 1\n}');
  });

  it("normalizes arrays, envelopes and key maps", () => {
    expect(
      normalizeSettingsResponse({
        data: [{ key: "tax", value: '{"mode":"INCLUSIVE"}' }],
      }),
    ).toEqual([{ key: "tax", value: { mode: "INCLUSIVE" }, updatedAt: undefined }]);
    expect(normalizeSettingsResponse({ currency: '"INR"', retries: 3 })).toEqual([
      { key: "currency", value: "INR" },
      { key: "retries", value: 3 },
    ]);
    expect(normalizeSettingsResponse(null)).toEqual([]);
  });
});

describe("draft helpers", () => {
  it("picks a stable key and summarizes a POS snapshot", () => {
    const draft = {
      id: "local-id",
      idempotencyKey: "draft-key",
      payload: {
        lines: [
          { quantity: 2, menuItem: { name: "Dosa" } },
          { quantity: 1, name: "Chai" },
        ],
        notes: "Serve hot",
        orderType: "DINE_IN",
      },
    };
    expect(getDraftKey(draft)).toBe("draft-key");
    expect(summarizeDraftPayload(draft.payload)).toEqual({
      itemCount: 2,
      quantity: 3,
      notes: "Serve hot",
      orderType: "DINE_IN",
      preview: "Dosa, Chai",
    });
  });

  it("normalizes and sorts synced drafts", () => {
    const drafts = normalizePosDrafts({
      data: [
        { key: "old", updatedAt: "2026-01-01T00:00:00Z", payload: {} },
        { key: "new", updatedAt: "2026-02-01T00:00:00Z", data: { lines: [] } },
      ],
    });
    expect(drafts.map((draft) => getDraftKey(draft))).toEqual(["new", "old"]);
    expect(summarizeDraftPayload(drafts[1]?.payload)).toMatchObject({ itemCount: 0 });
  });
});

describe("station helpers", () => {
  it("normalizes, sorts and validates stations", () => {
    expect(normalizeStation({ id: "s1", name: "Grill", code: "GR", sortOrder: "2" })).toEqual({
      id: "s1",
      name: "Grill",
      code: "GR",
      active: true,
      sortOrder: 2,
    });
    expect(normalizeStation({ name: "No id" })).toBeNull();
    const sorted = sortStations([
      { id: "b", name: "Beta", code: "B", active: true, sortOrder: 2 },
      { id: "a", name: "Alpha", code: "A", active: true, sortOrder: 1 },
    ]);
    expect(sorted.map((station) => station.id)).toEqual(["a", "b"]);
    expect(stationErrors({ name: "", code: "", active: true, sortOrder: 0 })).toEqual({
      name: "required",
      code: "required",
    });
    expect(buildStationPayload({ name: " Grill ", code: " GR ", active: false, sortOrder: "3" as unknown as number })).toEqual({
      name: "Grill",
      code: "GR",
      active: false,
      sortOrder: 3,
    });
  });
});
