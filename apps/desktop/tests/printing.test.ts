import { describe, expect, it, vi } from "vitest";
import { PrinterManager, thermalPageSize, thermalPrintOptions } from "../src/hardware/printer";
import type { BrowserWindowConstructor } from "../src/types/electron";

describe("thermal printing", () => {
  it("derives explicit page size, margins and copies from the receipt width", () => {
    const options = thermalPrintOptions({
      text: "receipt",
      html: "<pre>receipt</pre>",
      width: "58mm",
      copies: 2,
    });
    expect(options.silent).toBe(true);
    expect(options.printBackground).toBe(false);
    expect(options.copies).toBe(2);
    expect(options.pageSize).toEqual({ width: 58_000, height: 200_000 });
    expect(options.margins).toMatchObject({ marginType: "custom", top: 2_000, left: 2_000 });
    expect(thermalPageSize("80mm").width).toBe(80_000);
    // Copies outside the contract are clamped, never forwarded unchecked.
    expect(thermalPrintOptions({ text: "", html: "", width: "80mm", copies: 99 }).copies).toBe(2);
  });

  it("passes the thermal options to silent native webContents.print", async () => {
    const print = vi.fn((_options: Record<string, unknown>, callback: (success: boolean) => void) => {
      callback(true);
    });
    let window: FakeWindow | undefined;
    class FakeWindow {
      webContents = { print };
      destroyed = false;
      constructor() {
        window = this;
      }
      once(event: string, listener: () => void) {
        if (event === "did-finish-load") queueMicrotask(listener);
      }
      isDestroyed() {
        return this.destroyed;
      }
      destroy() {
        this.destroyed = true;
      }
      loadURL() {
        return Promise.resolve();
      }
    }

    const manager = new PrinterManager(
      FakeWindow as unknown as BrowserWindowConstructor,
      { width: "80mm" },
      "en",
    );
    const result = await manager.printReceipt({
      orderId: "order-1",
      orderNumber: "#1",
      width: "80mm",
      connection: "native",
      locale: "en",
      lines: [{ label: "Tea", quantity: 1, amountMinor: 100 }],
      subtotalMinor: 100,
      taxMinor: 0,
      totalMinor: 100,
      copies: 2,
    });

    expect(result.ok).toBe(true);
    expect(print).toHaveBeenCalledTimes(1);
    const options = print.mock.calls[0]?.[0];
    expect(options?.silent).toBe(true);
    expect(options?.printBackground).toBe(false);
    expect(options?.pageSize).toEqual({ width: 80_000, height: 200_000 });
    expect(options?.copies).toBe(2);
    expect(window?.destroyed).toBe(true);
  });
});
