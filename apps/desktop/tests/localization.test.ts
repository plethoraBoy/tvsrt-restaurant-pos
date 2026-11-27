import { describe, expect, it } from "vitest";
import { CashDrawerAdapter, CustomerDisplayAdapter } from "../src/hardware/peripherals";
import { ReceiptFormatter } from "../src/hardware/printer";
import { HidScannerStub, KeyboardWedgeScannerAdapter } from "../src/hardware/scanner";
import type { KitchenTicketInput, ReceiptInput } from "../src/shared/contract";

const TAMIL = /\p{Script=Tamil}/u;

const receipt: ReceiptInput = {
  orderId: "order-1",
  orderNumber: "A-42",
  width: "58mm",
  connection: "native",
  locale: "ta",
  lines: [{ label: "Masala Dosa", quantity: 2, amountMinor: 24000 }],
  subtotalMinor: 24000,
  taxMinor: 4320,
  totalMinor: 28320,
  copies: 1,
};

const kitchen: KitchenTicketInput = {
  orderId: "order-1",
  orderNumber: "A-42",
  station: "MAIN",
  width: "80mm",
  connection: "native",
  locale: "ta",
  items: [{ label: "Masala Dosa", quantity: 2 }],
};

describe("desktop localized hardware text", () => {
  it("formats receipts and kitchen tickets with Tamil labels but unchanged business data", () => {
    const formatter = new ReceiptFormatter("58mm", "ta");
    const text = formatter.formatReceipt(receipt);
    expect(text).toContain("ஆர்டர் #A-42");
    expect(text).toContain("இடைத்தொகை");
    expect(text).toContain("2x Masala Dosa");

    const ticket = formatter.formatKitchenTicket(kitchen);
    expect(ticket).toContain("சமையலறை டிக்கெட்");
    expect(ticket).toContain("நிலையம்: MAIN");
    expect(ticket).toContain("2x Masala Dosa");
  });

  it("localizes peripheral stubs and disabled states", () => {
    expect(TAMIL.test(new CashDrawerAdapter(undefined, "ta").status().message ?? "")).toBe(true);
    expect(TAMIL.test(new CustomerDisplayAdapter(undefined, "ta").status().message ?? "")).toBe(true);
    expect(TAMIL.test(new KeyboardWedgeScannerAdapter("ta").status().message ?? "")).toBe(true);
    expect(TAMIL.test(new HidScannerStub("ta").status().message ?? "")).toBe(true);
  });

  it("defaults to English when no locale is supplied", () => {
    expect(new ReceiptFormatter("58mm").formatReceipt({ ...receipt, locale: "en" })).toContain("Order #A-42");
    expect(new HidScannerStub().status().message).toBe("HID scanner adapter is not available in this build");
  });

  it("relocalizes hardware text when the renderer switches language", () => {
    const scanner = new KeyboardWedgeScannerAdapter("en");
    expect(scanner.status().message).toBe("Keyboard-wedge scanner is disabled");

    scanner.setLocale("ta");
    expect(TAMIL.test(scanner.status().message ?? "")).toBe(true);

    const formatter = new ReceiptFormatter("58mm", "en");
    formatter.setLocale("ta");
    const { locale: _locale, ...withoutLocale } = receipt;
    expect(formatter.formatReceipt(withoutLocale)).toContain("ஆர்டர் #A-42");
  });
});
