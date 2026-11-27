import {
  EMPTY_CHARGES,
  buildCartLine,
  normalizeMenuItem,
  tryCartTotals,
  type LooseMenuRecord,
  type PosCartLine,
  type PosMenuItemView,
} from "@restaurant-pos/pos-core";
import type { TaxRule } from "@restaurant-pos/types";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCartStore } from "@/store/cartStore";
import CartPanel from "./CartPanel";
import ItemCustomizer from "./ItemCustomizer";
import MenuBrowser from "./MenuBrowser";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

const TAX_RULE: TaxRule = {
  cgstRate: 9,
  sgstRate: 9,
  igstRate: 18,
  mode: "EXCLUSIVE",
  interState: false,
};

const ITEM: LooseMenuRecord = {
  id: "item-1",
  categoryId: "cat-1",
  name: "Masala Dosa",
  price: 120.5,
  taxRate: 18,
  isVeg: true,
  isBestseller: true,
  available: true,
  variants: [{ id: "var-1", name: "Large", priceDelta: 10 }],
  addonGroups: [
    {
      id: "group-1",
      name: "Extras",
      addons: [{ id: "addon-1", name: "Extra chutney", price: 5.5 }],
    },
  ],
};

const menuItem = normalizeMenuItem(ITEM, TAX_RULE);
const unavailableItem: PosMenuItemView = {
  ...menuItem,
  id: "item-2",
  name: "Sold out",
  available: false,
  variants: [],
  addonGroups: [],
};

describe("POS menu browser", () => {
  it("renders normalized minor-unit prices and handles selection", () => {
    const onSelect = vi.fn();
    render(
      <MenuBrowser
        items={[menuItem, unavailableItem]}
        categories={[]}
        categoryId={undefined}
        onCategoryChange={vi.fn()}
        search=""
        onSearchChange={vi.fn()}
        loading={false}
        onSelect={onSelect}
        cartCounts={{ [menuItem.id]: 2 }}
      />,
    );

    expect(screen.getByText("Masala Dosa")).toBeInTheDocument();
    expect(screen.getAllByText("₹120.50")).toHaveLength(2);
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sold out/ })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /Masala Dosa/ }));
    expect(onSelect).toHaveBeenCalledWith(menuItem);
  });
});

describe("POS item customizer", () => {
  it("builds a cart line from the chosen variant, add-ons and quantity", () => {
    const onAdd = vi.fn();
    render(
      <ItemCustomizer
        item={menuItem}
        locale="en"
        onClose={vi.fn()}
        onAdd={onAdd}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Extra chutney/ }));
    fireEvent.click(screen.getByRole("button", { name: "increaseQuantity" }));
    fireEvent.click(screen.getByRole("button", { name: /pos.item.add/ }));

    expect(onAdd).toHaveBeenCalledTimes(1);
    const line = onAdd.mock.calls[0]?.[0] as PosCartLine;
    expect(line.variantId).toBe("var-1");
    expect(line.addonIds).toEqual(["addon-1"]);
    expect(line.quantity).toBe(2);
    expect(line.unitPriceMinor).toBe(13050);
    expect(line.addonTotalMinor).toBe(550);
  });
});

describe("POS cart panel", () => {
  beforeEach(() => {
    localStorage.clear();
    useCartStore.setState({
      lines: [],
      notes: "",
      orderType: "TAKEAWAY",
      tableId: undefined,
      customerId: undefined,
      customerName: undefined,
      charges: { ...EMPTY_CHARGES },
      held: null,
      hydrated: false,
    });
  });

  it("edits charges in rupees and holds/resumes an order", () => {
    const line = buildCartLine(menuItem, { quantity: 1, addonIds: [] });
    act(() => useCartStore.getState().addLine(line));
    const totals = tryCartTotals([line], EMPTY_CHARGES, TAX_RULE);

    render(
      <CartPanel
        locale="en"
        floors={[]}
        customers={[]}
        totals={totals}
        placing={false}
        onPlaceOrder={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("pos.cart.discount"), {
      target: { value: "12.50" },
    });
    expect(useCartStore.getState().charges.orderDiscountMinor).toBe(1250);

    fireEvent.click(screen.getByRole("button", { name: "pos.cart.hold" }));
    expect(useCartStore.getState().held).not.toBeNull();
    expect(useCartStore.getState().lines).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "common.actions.confirm" }));
    expect(useCartStore.getState().held).toBeNull();
    expect(useCartStore.getState().lines).toHaveLength(1);
  });

  it("persists the cart so it survives a reload", () => {
    const line = buildCartLine(menuItem, { quantity: 2, addonIds: [] });
    act(() => useCartStore.getState().addLine(line));

    const saved = JSON.parse(localStorage.getItem("pos_cart_v2") ?? "{}") as {
      lines?: Array<{ quantity: number }>;
    };
    expect(saved.lines?.[0]?.quantity).toBe(2);
  });
});
