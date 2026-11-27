import { describe, expect, it } from "vitest";
import {
  buildCreateBatchPayload,
  buildRecordUsagePayload,
  emptyBatchForm,
  isValidDateOnly,
  isValidPositiveDecimal,
} from "../../src/lib/inventory/batchForm";

const validDraft = {
  ...emptyBatchForm(),
  batchCode: " BATCH-1 ",
  ingredientId: " ing-1 ",
  expiryDate: "2026-12-01",
  quantity: " 1.250 ",
  unitCost: "120.50",
  supplierId: " sup-1 ",
  purchaseOrderId: " po-1 ",
};

describe("batch form validation", () => {
  it("builds a trimmed request payload with optional links", () => {
    const result = buildCreateBatchPayload(" branch-1 ", validDraft);
    expect(result).toEqual({
      ok: true,
      payload: {
        branchId: "branch-1",
        ingredientId: "ing-1",
        batchCode: "BATCH-1",
        expiryDate: "2026-12-01",
        quantity: "1.250",
        unitCost: "120.50",
        supplierId: "sup-1",
        purchaseOrderId: "po-1",
      },
    });
  });

  it("omits empty optional fields", () => {
    const result = buildCreateBatchPayload("branch-1", {
      ...validDraft,
      unitCost: "",
      supplierId: "",
      purchaseOrderId: "",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload).not.toHaveProperty("unitCost");
      expect(result.payload).not.toHaveProperty("supplierId");
      expect(result.payload).not.toHaveProperty("purchaseOrderId");
    }
  });

  it("rejects missing branches, invalid dates and over-precise quantities", () => {
    expect(buildCreateBatchPayload("", validDraft)).toEqual({ ok: false, reason: "missing-branch" });
    expect(buildCreateBatchPayload("branch-1", { ...validDraft, expiryDate: "2026-02-30" })).toEqual({
      ok: false,
      reason: "invalid-date",
    });
    expect(buildCreateBatchPayload("branch-1", { ...validDraft, quantity: "1.2345" })).toEqual({
      ok: false,
      reason: "invalid-quantity",
    });
    expect(buildCreateBatchPayload("branch-1", { ...validDraft, unitCost: "1.234" })).toEqual({
      ok: false,
      reason: "invalid-cost",
    });
  });

  it("validates date-only and positive decimal inputs", () => {
    expect(isValidDateOnly("2026-11-21")).toBe(true);
    expect(isValidDateOnly("2026-11-21T00:00:00Z")).toBe(false);
    expect(isValidPositiveDecimal("0.125", 3)).toBe(true);
    expect(isValidPositiveDecimal("0", 3)).toBe(false);
    expect(isValidPositiveDecimal("-1", 3)).toBe(false);
  });

  it("builds a decimal-safe usage payload", () => {
    expect(buildRecordUsagePayload(" 0.125 ", "WASTAGE")).toEqual({
      ok: true,
      payload: { quantity: "0.125", usageType: "WASTAGE" },
    });
    expect(buildRecordUsagePayload("0.0001", "USAGE")).toEqual({
      ok: false,
      reason: "invalid-quantity",
    });
  });
});
