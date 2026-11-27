import { describe, expect, it } from "vitest";
import {
  buildBranchPayload,
  buildDiscountPayload,
  buildPurchaseOrderPayload,
  buildRefundPayload,
  buildReservationPayload,
  buildShiftPayload,
  buildTaxPayload,
  canIssueRefund,
  formatAuditDetails,
  fromDateTimeLocal,
  normalizeDiscountType,
  statusTone,
  toDateTimeLocal,
} from "../../src/components/business/forms";

describe("business form payload helpers", () => {
  it("builds a trimmed branch payload and rejects missing identifiers", () => {
    const result = buildBranchPayload({
      name: "  Main Branch ",
      code: " main ",
      address: " 12 MG Road ",
      phone: "  ",
      restaurantId: " rest-1 ",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload).toEqual({
        name: "Main Branch",
        code: "main",
        address: "12 MG Road",
        phone: null,
        restaurantId: "rest-1",
      });
    }
    expect(buildBranchPayload({ name: "", code: "x", address: "", phone: "", restaurantId: "r" }).ok).toBe(false);
  });

  it("normalizes discount types and validates percent values", () => {
    expect(normalizeDiscountType(" percent ")).toBe("PERCENT");
    expect(normalizeDiscountType("anything")).toBe("FIXED");
    const percent = buildDiscountPayload({ name: " Weekend ", type: "percent", value: "12.5", active: true });
    expect(percent.ok).toBe(true);
    if (percent.ok) expect(percent.payload).toEqual({ name: "Weekend", type: "PERCENT", value: 12.5, active: true });
    expect(buildDiscountPayload({ name: "Bad", type: "PERCENT", value: "101", active: true }).ok).toBe(false);
    expect(buildDiscountPayload({ name: "Bad", type: "FIXED", value: "-1", active: true }).ok).toBe(false);
  });

  it("round-trips datetime-local values and validates reservations", () => {
    const local = toDateTimeLocal("2026-12-24T10:30:00.000Z");
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(fromDateTimeLocal(local)).not.toBeNull();
    expect(fromDateTimeLocal("not-a-date")).toBeNull();

    const result = buildReservationPayload({
      customerName: " Asha ",
      phone: " ",
      partySize: "4",
      time: local,
      tableId: " table-1 ",
      status: "booked",
      notes: "  Window seat ",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload).toEqual({
        customerName: "Asha",
        phone: null,
        partySize: 4,
        time: fromDateTimeLocal(local),
        tableId: "table-1",
        status: "BOOKED",
        notes: "Window seat",
      });
    }
    expect(buildReservationPayload({
      customerName: "Asha",
      phone: "",
      partySize: "0",
      time: local,
      tableId: "",
      status: "",
      notes: "",
    }).ok).toBe(false);
  });

  it("builds shift payloads with optional closing values", () => {
    const result = buildShiftPayload({
      userId: " user-1 ",
      branchId: " branch-1 ",
      startTime: "2026-11-22T09:00",
      endTime: "",
      openingCash: "500.50",
      closingCash: "",
      status: "",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.userId).toBe("user-1");
      expect(result.payload.endTime).toBeNull();
      expect(result.payload.closingCash).toBeNull();
      expect(result.payload.openingCash).toBe(500.5);
      expect(result.payload.status).toBe("OPEN");
    }
    expect(buildShiftPayload({
      userId: "u",
      branchId: "b",
      startTime: "bad",
      endTime: "",
      openingCash: "0",
      closingCash: "",
      status: "OPEN",
    }).ok).toBe(false);
  });

  it("builds purchase orders with valid lines and a computed total", () => {
    const result = buildPurchaseOrderPayload({
      supplierId: " supplier-1 ",
      branchId: " branch-1 ",
      status: "draft",
      items: [
        { ingredientId: " ing-1 ", quantity: "2", unitCost: "10.25" },
        { ingredientId: "", quantity: "5", unitCost: "1" },
        { ingredientId: " ing-2 ", quantity: "0", unitCost: "1" },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.items).toHaveLength(1);
      expect(result.payload.total).toBe(20.5);
      expect(result.payload.status).toBe("DRAFT");
    }
    expect(buildPurchaseOrderPayload({
      supplierId: "s",
      branchId: "b",
      status: "DRAFT",
      items: [{ ingredientId: "", quantity: "1", unitCost: "1" }],
    }).ok).toBe(false);
  });

  it("validates tax updates and refunds", () => {
    const tax = buildTaxPayload({ name: " GST ", cgst: "2.5", sgst: "2.5", igst: 0, serviceCharge: "5", active: true });
    expect(tax.ok).toBe(true);
    if (tax.ok) expect(tax.payload.cgst).toBe(2.5);
    expect(buildTaxPayload({ name: "GST", cgst: "101", sgst: 0, igst: 0, serviceCharge: 0, active: true }).ok).toBe(false);

    const refund = buildRefundPayload({ orderId: " order-1 ", amount: "50", reason: " Duplicate charge " });
    expect(refund.ok).toBe(true);
    expect(canIssueRefund(50, 200, 100)).toBe(true);
    expect(canIssueRefund(150, 200, 100)).toBe(false);
    expect(canIssueRefund(-1, 200, 0)).toBe(false);
  });

  it("formats audit details and status tones", () => {
    expect(formatAuditDetails('{"amount":125,"reason":"void"}')).toBe("amount: 125 · reason: void");
    expect(formatAuditDetails("plain text")).toBe("plain text");
    expect(formatAuditDetails(null)).toBe("");
    expect(statusTone("COMPLETED")).toBe("success");
    expect(statusTone("CANCELLED")).toBe("danger");
    expect(statusTone("DRAFT")).toBe("warning");
    expect(statusTone("UNKNOWN")).toBe("neutral");
  });
});
