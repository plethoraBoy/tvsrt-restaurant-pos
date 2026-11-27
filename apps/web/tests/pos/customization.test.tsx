import {
  normalizeMenuItem,
  type LooseMenuRecord,
  type PosCartLine,
} from "@restaurant-pos/pos-core";
import type { TaxRule } from "@restaurant-pos/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CustomizationEditor from "@/components/pos/CustomizationEditor";

const i18n = vi.hoisted(() => ({
  translate: (key: string, values?: Record<string, string | number>) => {
    const defaultValue = values?.defaultValue;
    let text = typeof defaultValue === "string" ? defaultValue : key;
    if (!values) return text;
    for (const [name, value] of Object.entries(values)) {
      if (name === "defaultValue") continue;
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  },
}));

vi.mock("next-intl", () => ({
  useTranslations: () => i18n.translate,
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
  available: true,
  variants: [
    { id: "regular", name: "Regular", priceDelta: 0 },
    { id: "large", name: "Large", priceDelta: 10 },
  ],
  addonGroups: [
    {
      id: "extras",
      name: "Extras",
      required: true,
      minSelect: 1,
      maxSelect: 2,
      addons: [
        { id: "chutney", name: "Extra chutney", price: 5.5 },
        { id: "sambar", name: "Extra sambar", price: 7.5 },
        { id: "pickle", name: "Pickle", price: 0 },
      ],
    },
  ],
};

const item = normalizeMenuItem(ITEM, TAX_RULE);

afterEach(() => {
  cleanup();
});

describe("POS customization editor", () => {
  it("prices variant and add-on deltas and builds a stable cart line", () => {
    const onAdd = vi.fn();
    const onClose = vi.fn();

    render(
      <CustomizationEditor
        item={item}
        locale="en"
        onClose={onClose}
        onAdd={onAdd}
      />,
    );

    expect(screen.getByText("Customize item")).toBeInTheDocument();
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(screen.getByText("Max 2")).toBeInTheDocument();
    expect(screen.getByText("+₹10.00")).toBeInTheDocument();
    expect(screen.getByText("+₹5.50")).toBeInTheDocument();

    const addButton = screen.getByRole("button", { name: /pos\.item\.add/ });
    expect(addButton).toBeDisabled();
    expect(addButton).toHaveAccessibleDescription("Choose at least 1");

    fireEvent.click(screen.getByRole("radio", { name: /Large/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Extra chutney/ }));
    fireEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    fireEvent.click(screen.getByRole("button", { name: "Increase quantity" }));

    expect(addButton).toBeEnabled();
    // (₹120.50 base + ₹10.00 variant + ₹5.50 add-on) × 3
    expect(addButton).toHaveTextContent("₹408.00");
    fireEvent.click(addButton);

    expect(onAdd).toHaveBeenCalledTimes(1);
    const line = onAdd.mock.calls[0]?.[0] as PosCartLine;
    expect(line.key).toBe("item-1|large|chutney");
    expect(line.variantId).toBe("large");
    expect(line.variantName).toBe("Large");
    expect(line.addonIds).toEqual(["chutney"]);
    expect(line.addonNames).toEqual(["Extra chutney"]);
    expect(line.unitPriceMinor).toBe(13050);
    expect(line.addonTotalMinor).toBe(550);
    expect(line.quantity).toBe(3);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("enforces the group maximum and closes on Escape", () => {
    const onClose = vi.fn();

    render(
      <CustomizationEditor
        item={item}
        locale="en"
        largeControls
        onClose={onClose}
        onAdd={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: /Extra chutney/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Extra sambar/ }));

    expect(screen.getByRole("checkbox", { name: /Pickle/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /pos\.item\.add/ })).toBeEnabled();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
