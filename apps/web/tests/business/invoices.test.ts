import { describe, expect, it } from "vitest";
import { invoiceFileName, safeExternalUrl } from "../../src/components/business/invoices";

describe("invoice document helpers", () => {
  it("builds safe file names from invoice numbers", () => {
    expect(invoiceFileName("INV/2026/001", "pdf")).toBe("INV-2026-001.pdf");
    expect(invoiceFileName("  ", "txt")).toBe("invoice.txt");
  });

  it("only allows http(s) share links", () => {
    expect(safeExternalUrl("https://wa.me/919876543210?text=hi")).toBe("https://wa.me/919876543210?text=hi");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("not a url")).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });
});
