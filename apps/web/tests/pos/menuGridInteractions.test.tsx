import { normalizeMenuItem, type LooseMenuRecord } from "@restaurant-pos/pos-core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TaxRule } from "@restaurant-pos/types";
import type { ComponentProps } from "react";
import PosMenuGrid from "@/components/pos/PosMenuGrid";

// The shared configuration preset is mid-refactor in another workspace; stub
// the few values this test needs so the grid's own behaviour can be verified.
vi.mock("@restaurant-pos/configuration", () => ({
  APPEARANCE_MODES: ["light", "dark"],
  LOCALES: ["en", "ta"],
  DESIGN_TOKENS: {},
  RESTAURANT_PALETTE: { light: {}, dark: {} },
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    typeof values?.defaultValue === "string" ? values.defaultValue : key,
  useLocale: () => "en",
}));

// Keep this interaction test independent of the shared UI package's theme
// preset; the grid's own behaviour is what is under test here.
vi.mock("@restaurant-pos/ui", async () => {
  const React = await import("react");
  const TabsContext = React.createContext<{ value: string; onChange?: (value: string) => void }>({
    value: "",
  });
  const Root = ({
    value,
    onValueChange,
    children,
  }: {
    value: string;
    onValueChange?: (value: string) => void;
    children: React.ReactNode;
  }) =>
    React.createElement(TabsContext.Provider, { value: { value, onChange: onValueChange } }, children);
  const List = ({ children }: { children: React.ReactNode }) =>
    React.createElement("div", { role: "tablist" }, children);
  const Trigger = ({ children, value, ...props }: { children: React.ReactNode; value: string }) => {
    const context = React.useContext(TabsContext);
    return React.createElement(
      "button",
      {
        type: "button",
        role: "tab",
        "aria-selected": context.value === value,
        onClick: () => context.onChange?.(value),
        ...props,
      },
      children,
    );
  };
  return {
    Tabs: Root,
    TabsList: List,
    TabsTrigger: Trigger,
    VerticalTabs: Root,
    VerticalTabsList: List,
    VerticalTabsTrigger: Trigger,
    Skeleton: ({ className }: { className?: string }) => React.createElement("div", { className }),
  };
});

const TAX_RULE: TaxRule = {
  cgstRate: 9,
  sgstRate: 9,
  igstRate: 18,
  mode: "EXCLUSIVE",
  interState: false,
};

function item(id: string, categoryId: string): ReturnType<typeof normalizeMenuItem> {
  const raw: LooseMenuRecord = {
    id,
    categoryId,
    name: `Item ${id}`,
    price: 100,
    taxRate: 18,
    isVeg: true,
    available: true,
    variants: [],
    addonGroups: [],
  };
  return normalizeMenuItem(raw, TAX_RULE);
}

function renderGrid(overrides: Partial<ComponentProps<typeof PosMenuGrid>> = {}) {
  const onBarcode = vi.fn();
  render(
    <PosMenuGrid
      items={[item("1", "cat-1")]}
      categories={[
        { id: "cat-1", name: "Popular" },
        { id: "cat-2", name: "Empty" },
      ]}
      categoryId={undefined}
      onCategoryChange={vi.fn()}
      search=""
      onSearchChange={vi.fn()}
      loading={false}
      onBarcode={onBarcode}
      categoryCounts={{ all: 1, byCategory: { "cat-1": 1, "cat-2": 0 } }}
      onSelect={vi.fn()}
      cartCounts={{}}
      {...overrides}
    />,
  );
  return { onBarcode };
}

afterEach(() => cleanup());

describe("POS menu grid interactions", () => {
  it("exposes a focusable search input and submits barcodes locally", () => {
    const { onBarcode } = renderGrid();
    const search = document.querySelector<HTMLInputElement>("[data-pos-search]");
    expect(search).toBeTruthy();

    const barcode = document.querySelector<HTMLInputElement>("[data-pos-barcode]");
    expect(barcode).toBeTruthy();
    fireEvent.change(barcode!, { target: { value: "SKU-42" } });
    fireEvent.submit(barcode!.closest("form")!);
    expect(onBarcode).toHaveBeenCalledWith("SKU-42");
  });

  it("marks a category with no matching items and shows a friendly message", () => {
    renderGrid({ barcodeMessage: "No menu item found for SKU-42" });
    expect(screen.getByText("No menu item found for SKU-42")).toBeInTheDocument();
    const triggers = screen.getAllByRole("tab");
    const empty = triggers.find((trigger) => within(trigger).queryByText("Empty"));
    expect(empty?.getAttribute("data-empty")).toBe("true");
  });

  it("paginates large menus in chunks with a load-more control", () => {
    const items = Array.from({ length: 70 }, (_, index) => item(String(index + 1), "cat-1"));
    renderGrid({ items, categoryCounts: { all: 70, byCategory: { "cat-1": 70, "cat-2": 0 } } });
    const tiles = () => document.querySelectorAll('[data-pos-action="quick-add"]');
    expect(tiles()).toHaveLength(64);
    fireEvent.click(screen.getByRole("button", { name: /Load more/ }));
    expect(tiles()).toHaveLength(70);
  });
});
