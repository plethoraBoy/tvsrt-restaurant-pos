import { describe, expect, it } from "vitest";
import { CashDrawerAdapter } from "../src/hardware/peripherals";
import { PrinterManager, ReceiptFormatter } from "../src/hardware/printer";
import type { BrowserWindowConstructor } from "../src/types/electron";
import { KeyboardWedgeScannerAdapter } from "../src/hardware/scanner";

describe("hardware adapters", () => {
  it("formats receipts at shared thermal widths", () => {
    expect(new ReceiptFormatter("58mm").divider()).toHaveLength(32);
    expect(new ReceiptFormatter("80mm").divider()).toHaveLength(48);
  });

  it("collects keyboard-wedge scans terminated by Enter", () => {
    const scanner = new KeyboardWedgeScannerAdapter();
    scanner.configure({ enabled: true, minLength: 3, maxLength: 128, interKeyDelayMs: 200 });
    expect(scanner.handleKey("9", 0)).toBeNull();
    expect(scanner.handleKey("8", 10)).toBeNull();
    expect(scanner.handleKey("7", 20)).toBeNull();
    const event = scanner.handleKey("Enter", 30);
    expect(event?.code).toBe("987");
    expect(event?.source).toBe("keyboard-wedge");
  });

  it("converts drawer failures to structured status", async () => {
    const drawer = new CashDrawerAdapter(async () => {
      throw new Error("drawer offline");
    });
    const result = await drawer.open({ pulseMs: 100 });
    expect(result.ok).toBe(false);
    expect(result.status.overall).toBe("error");
    expect(result.detail).toBe("Cash drawer failed");
  });

  it("reports stub printer connections as failures instead of fake successes", async () => {
    const printer = new PrinterManager(
      class {} as unknown as BrowserWindowConstructor,
      { width: "80mm" },
      "en",
    );
    const result = await printer.printReceipt({
      orderId: "order-1",
      orderNumber: "#1",
      width: "80mm",
      connection: "usb",
      locale: "en",
      lines: [{ label: "Tea", quantity: 1, amountMinor: 100 }],
      subtotalMinor: 100,
      taxMinor: 0,
      totalMinor: 100,
      copies: 1,
    });

    expect(result.ok).toBe(false);
    expect(result.detail).toContain("usb");
  });
});
