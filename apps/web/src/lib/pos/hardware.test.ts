import type { PosCartLine } from "@restaurant-pos/pos-core";
import type { TaxRule } from "@restaurant-pos/types";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildNativeKitchenTicketRequest,
  buildNativeReceiptRequest,
  getPosHardwareBridge,
  resolvePrinterStatus,
  type HardwareStatusView,
} from "./hardware";

const TAX_RULE: TaxRule = {
  cgstRate: 9,
  sgstRate: 9,
  igstRate: 18,
  mode: "EXCLUSIVE",
  interState: false,
};

const LINE: PosCartLine = {
  key: "item-1||",
  menuItemId: "item-1",
  name: "Butter Chicken",
  addonIds: [],
  addonNames: [],
  unitPriceMinor: 32000,
  addonTotalMinor: 0,
  quantity: 1,
  taxRule: TAX_RULE,
  isVeg: false,
};

function status(state: "ready" | "error"): HardwareStatusView {
  return {
    overall: state,
    components: [
      {
        id: "receipt-printer",
        kind: "receipt-printer",
        state,
        lastCheckedAt: "2026-11-23T07:00:00Z",
      },
    ],
  };
}

describe("POS hardware bridge", () => {
  afterEach(() => {
    Reflect.deleteProperty(window, "posDesktop");
  });

  it("only reports online for a real ready printer", () => {
    expect(resolvePrinterStatus(null)).toBe("unavailable");
    expect(resolvePrinterStatus(status("ready"))).toBe("online");
    expect(resolvePrinterStatus(status("error"))).toBe("offline");
  });

  it("does not expose an incomplete bridge", () => {
    expect(getPosHardwareBridge()).toBeNull();
    Object.defineProperty(window, "posDesktop", {
      configurable: true,
      value: { hardware: { getStatus: async () => status("ready") } },
    });
    expect(getPosHardwareBridge()).toBeNull();
  });

  it("maps placed orders to native receipt and kitchen ticket payloads", () => {
    const receipt = buildNativeReceiptRequest({
      locale: "en",
      orderId: "order-1",
      orderNumber: "ORD-1",
      lines: [LINE],
      subtotal: "320.00",
      tax: "16.00",
      total: "336.00",
    });
    expect(receipt).toMatchObject({
      orderId: "order-1",
      orderNumber: "ORD-1",
      subtotalMinor: 32000,
      taxMinor: 1600,
      totalMinor: 33600,
      connection: "native",
    });
    expect(receipt.footer).toContain("Sky View");

    const ticket = buildNativeKitchenTicketRequest({
      locale: "en",
      orderId: "order-1",
      orderNumber: "ORD-1",
      lines: [{ ...LINE, notes: "No onion" }],
    });
    expect(ticket.items).toEqual([{ label: "1 x Butter Chicken" }]);
    expect(ticket.notes).toBe("Butter Chicken: No onion");
  });
});
