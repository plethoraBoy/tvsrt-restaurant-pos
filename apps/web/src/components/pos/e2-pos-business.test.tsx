import type { ComponentProps } from "react";
import {
  EMPTY_CHARGES,
  buildCartLine,
  buildOrderDraft,
  normalizeMenuItem,
  tryCartTotals,
  type LooseMenuRecord,
} from "@restaurant-pos/pos-core";
import type { TaxRule } from "@restaurant-pos/types";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCartStore } from "@/store/cartStore";
import PosMenuGrid from "./PosMenuGrid";
import PosPrintActions, {
  buildKitchenTicketText,
  printTextDocument,
} from "./PosPrintActions";

vi.mock("next-intl", () => ({
  useTranslations: () =>
    (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
  useLocale: () => "en",
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: ComponentProps<"a">) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: () => true }),
}));

const TAX_RULE: TaxRule = {
  cgstRate: 9,
  sgstRate: 9,
  igstRate: 18,
  mode: "EXCLUSIVE",
  interState: false,
};

const ITEM: LooseMenuRecord = {
  id: "e2-item",
  categoryId: "e2-category",
  name: "E2 Dosa",
  price: 120.5,
  taxRate: 18,
  isVeg: true,
  available: true,
  addonGroups: [{ id: "e2-group", name: "Extras", addons: [{ id: "e2-addon", name: "Chutney", price: 5.5 }] }],
};
const menuItem = normalizeMenuItem(ITEM, TAX_RULE);
const line = buildCartLine(menuItem, { quantity: 1, addonIds: ["e2-addon"] });

describe("E2 POS cart operations", () => {
  beforeEach(() => {
    localStorage.clear();
    useCartStore.setState({
      lines: [],
      notes: "",
      orderType: "TAKEAWAY",
      charges: { ...EMPTY_CHARGES },
      held: null,
      hydrated: false,
      idempotencyKey: undefined,
    });
  });

  it("adds, merges, decrements and removes lines by stable selection key", () => {
    act(() => useCartStore.getState().addLine(line));
    expect(useCartStore.getState().lines).toHaveLength(1);

    act(() => useCartStore.getState().addLine(line));
    expect(useCartStore.getState().lines[0].quantity).toBe(2);

    act(() => useCartStore.getState().changeQuantity(line.key, -1));
    expect(useCartStore.getState().lines[0].quantity).toBe(1);

    act(() => useCartStore.getState().changeQuantity(line.key, -1));
    expect(useCartStore.getState().lines).toHaveLength(0);

    act(() => useCartStore.getState().addLine(line));
    act(() => useCartStore.getState().setIdempotencyKey("stale-key"));
    act(() => useCartStore.getState().removeLine(line.key));
    expect(useCartStore.getState().lines).toHaveLength(0);
    expect(useCartStore.getState().idempotencyKey).toBeUndefined();
  });

  it("uses exact paise for discount, GST, charges and delivery", () => {
    const totals = tryCartTotals(
      [{ ...line, quantity: 2 }],
      {
        orderDiscountMinor: 1250,
        serviceChargeMinor: 1000,
        serviceChargeTaxable: false,
        deliveryChargeMinor: 500,
      },
      TAX_RULE,
    );
    expect(totals).not.toBeNull();
    // Shared totals charge selected add-ons once per line, not once per unit.
    expect(totals!.subtotalMinor).toBe(24650);
    expect(totals!.discountMinor).toBe(1250);
    expect(totals!.cgstMinor).toBe(2106);
    expect(totals!.sgstMinor).toBe(2106);
    expect(totals!.taxMinor).toBe(4212);
    expect(totals!.totalMinor).toBe(29112);
  });

  it("rejects excessive discounts and empty checkout drafts before submission", () => {
    expect(
      tryCartTotals([line], { ...EMPTY_CHARGES, orderDiscountMinor: 999999 }, TAX_RULE),
    ).toBeNull();
    const draft = buildOrderDraft({
      branchId: "branch-1",
      orderType: "TAKEAWAY",
      lines: [],
    });
    expect(draft.ok).toBe(false);
  });
});

describe("E2 POS responsive category rail", () => {
  it("uses horizontal categories on narrow touch screens and a vertical rail on desktop", () => {
    const setWidth = (width: number) => {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
    };
    setWidth(375);
    const { container } = render(
      <PosMenuGrid
        items={[menuItem]}
        categories={[{ id: "e2-category", name: "E2" }]}
        onCategoryChange={vi.fn()}
        search=""
        onSearchChange={vi.fn()}
        loading={false}
        onSelect={vi.fn()}
        cartCounts={{}}
      />,
    );
    expect(container.querySelector('[data-orientation="horizontal"]')).toBeTruthy();

    act(() => {
      setWidth(1280);
      fireEvent(window, new Event("resize"));
    });
    expect(container.querySelector('[data-orientation="vertical"]')).toBeTruthy();
    expect(screen.getByPlaceholderText("Search menu")).toBeInTheDocument();
  });
});

describe("E2 POS kitchen ticket and bill printing", () => {
  it("builds a preparation-only KOT with quantity, variants, add-ons and notes", () => {
    const text = buildKitchenTicketText({
      lines: [{ ...line, quantity: 2, notes: "No onion" }],
      locale: "en",
      orderNumber: "ORD-42",
      tableName: "Table 7",
      orderType: "DINE_IN",
      issuedAt: new Date("2026-11-23T10:00:00Z"),
    });
    expect(text).toContain("KITCHEN ORDER TICKET (KOT)");
    expect(text).toContain("ORD-42");
    expect(text).toContain("Table 7");
    expect(text).toContain("2 x E2 Dosa");
    expect(text).toContain("Add-ons: Chutney");
    expect(text).toContain("No onion");
    expect(text).not.toMatch(/[₹$]/);
  });

  it("prints the authoritative receipt text and permits KOT reprint after checkout", () => {
    const pre = { textContent: "" };
    const doc = {
      open: vi.fn(),
      write: vi.fn(),
      close: vi.fn(),
      title: "",
      querySelector: vi.fn(() => pre),
    };
    const win = { document: doc, focus: vi.fn(), print: vi.fn() };
    const open = vi.fn(() => win);
    vi.spyOn(window, "open").mockImplementation(open as never);

    expect(printTextDocument("ORD-42 receipt", "TOTAL 120.50")).toBe(true);
    expect(doc.title).toBe("ORD-42 receipt");
    expect(pre.textContent).toBe("TOTAL 120.50");
    expect(win.print).toHaveBeenCalledTimes(1);

    render(
      <PosPrintActions
        lines={[]}
        locale="en"
        billReady
        onPrintBill={vi.fn()}
        ticket={{ lines: [line], orderNumber: "ORD-42" }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Print kitchen ticket (KOT)" }));
    expect(pre.textContent).toContain("ORD-42");
    expect(screen.getByRole("button", { name: "Print receipt" })).toBeEnabled();
    expect(screen.getByRole("link", { name: /Billing and receipts/ })).toHaveAttribute(
      "href",
      "/invoices",
    );
    expect(screen.getByRole("link", { name: /Printer devices/ })).toHaveAttribute(
      "href",
      "/enterprise/device-management",
    );
    vi.restoreAllMocks();
  });
});
