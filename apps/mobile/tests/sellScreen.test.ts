import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  calculateSellTotals,
  parseMoneyInputToMinor,
  toCartLine,
} from "@/features/sell/cart";
import {
  cartPresentationForWidth,
  isTabletWidth,
  productColumnsForWidth,
  sellLayoutForWidth,
} from "@/features/sell/layout";
import {
  buildProductsPath,
  fetchProducts,
  findVariantBySku,
  mergeProducts,
  normalizeProduct,
  type CatalogClient,
} from "@/lib/api/products";

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");

const rawDosa = {
  id: "item-1",
  categoryId: "cat-1",
  name: "Masala Dosa",
  description: "Crisp rice crepe",
  price: "12.50",
  taxRate: "5",
  isVeg: true,
  available: true,
  isBestseller: true,
  imageUrl: null,
  variants: [
    { id: "variant-1", name: "Large", sku: "DOSA-L", priceDelta: "2.00", available: true },
    { id: "variant-2", name: "Regular", sku: null, priceDeltaMinor: 0, available: true },
  ],
};

const rawIdli = { id: "item-2", categoryId: "cat-2", name: "Idli", priceMinor: 3000, available: true, variants: [] };

describe("sell product query mapping and updatedSince", () => {
  it("normalizes prices and variant deltas to integer minor units", () => {
    const product = normalizeProduct(rawDosa);
    expect(product).not.toBeNull();
    expect(product?.priceMinor).toBe(1250);
    expect(product?.categoryId).toBe("cat-1");
    expect(product?.variants[0]).toMatchObject({ sku: "DOSA-L", priceDeltaMinor: 200 });
    expect(product?.badge).toBe("Bestseller");

    const alreadyMinor = normalizeProduct(rawIdli);
    expect(alreadyMinor?.priceMinor).toBe(3000);
    expect(normalizeProduct({ name: "no id" })).toBeNull();
  });

  it("builds the /menu-items path with an encoded updatedSince cursor", () => {
    expect(buildProductsPath()).toBe("/menu-items");
    expect(buildProductsPath(null)).toBe("/menu-items");
    expect(buildProductsPath("2026-11-26T10:30:00.000Z")).toBe(
      "/menu-items?updatedSince=2026-11-26T10%3A30%3A00.000Z",
    );
  });

  it("maps the API response through the injected client", async () => {
    const get = vi.fn(async () => [rawDosa, rawIdli]) as unknown as CatalogClient["get"];
    const client: CatalogClient = { get };
    const products = await fetchProducts(client, { updatedSince: "2026-11-26T09:00:00.000Z" });

    expect(get).toHaveBeenCalledWith("/menu-items?updatedSince=2026-11-26T09%3A00%3A00.000Z", {
      signal: undefined,
    });
    expect(products.map((product) => product.id)).toEqual(["item-1", "item-2"]);
    expect(products[1].priceMinor).toBe(3000);
  });

  it("merges an incremental response into the cached catalog", () => {
    const initial = [normalizeProduct(rawDosa)!, normalizeProduct(rawIdli)!];
    const updated = [{ ...normalizeProduct(rawDosa)!, priceMinor: 1300 }];
    const merged = mergeProducts(initial, updated);
    expect(merged).toHaveLength(2);
    expect(merged[0].priceMinor).toBe(1300);
    expect(merged[0].name).toBe("Masala Dosa");
    expect(merged[1].priceMinor).toBe(3000);
  });
});

describe("barcode lookup", () => {
  it("matches MenuVariant.sku ignoring case and surrounding spaces", () => {
    const products = [normalizeProduct(rawDosa)!, normalizeProduct(rawIdli)!];
    const match = findVariantBySku(products, "  dosa-l  ");
    expect(match?.product.id).toBe("item-1");
    expect(match?.variant.id).toBe("variant-1");
    expect(findVariantBySku(products, "UNKNOWN-SKU")).toBeNull();
    expect(findVariantBySku(products, "  ")).toBeNull();
  });

  it("uses the matched variant's price delta when building a cart line", () => {
    const product = normalizeProduct(rawDosa)!;
    const variant = product.variants[0];
    expect(toCartLine(product, variant, 1).unitPriceMinor).toBe(1450);
  });
});

describe("cart totals in minor units", () => {
  const product = normalizeProduct(rawDosa)!;
  const large = toCartLine(product, product.variants[0], 2);
  const regular = toCartLine(product, null, 1);

  it("adds line and bill discounts with integer arithmetic", () => {
    const totals = calculateSellTotals({
      lines: [large, regular],
      lineDiscounts: { [large.key]: 500 },
      billDiscountMinor: 250,
    });
    expect(Number.isInteger(totals.subtotalMinor)).toBe(true);
    expect(totals.subtotalMinor).toBe(4150);
    expect(totals.discountMinor).toBe(750);
    expect(totals.totalMinor).toBe(3400);
    expect(totals.itemCount).toBe(3);
  });

  it("clamps discounts so totals never go negative", () => {
    const totals = calculateSellTotals({
      lines: [regular],
      lineDiscounts: { [regular.key]: 9999 },
      billDiscountMinor: 9999,
    });
    expect(totals.discountMinor).toBe(1250);
    expect(totals.totalMinor).toBe(0);
  });

  it("uses server tax/total breakdown when present", () => {
    const totals = calculateSellTotals({
      lines: [regular],
      billDiscountMinor: 100,
      serverTotals: { cgstMinor: 45, sgstMinor: 45, taxMinor: 90, totalMinor: 2500 },
    });
    expect(totals.serverProvided).toBe(true);
    expect(totals.taxMinor).toBe(90);
    expect(totals.cgstMinor).toBe(45);
    expect(totals.totalMinor).toBe(2500);
  });

  it("parses rupee input into integer paise", () => {
    expect(parseMoneyInputToMinor("12.5")).toBe(1250);
    expect(parseMoneyInputToMinor("12.55")).toBe(1255);
    expect(parseMoneyInputToMinor("0")).toBe(0);
    expect(parseMoneyInputToMinor("nonsense")).toBe(0);
  });
});

describe("tablet breakpoint decision", () => {
  it("switches the cart from sheet to panel at 768dp", () => {
    expect(sellLayoutForWidth(767)).toBe("phone");
    expect(sellLayoutForWidth(768)).toBe("tablet");
    expect(isTabletWidth(1024)).toBe(true);
    expect(cartPresentationForWidth(390)).toBe("sheet");
    expect(cartPresentationForWidth(820)).toBe("panel");
  });

  it("uses 2 columns on phones, 3 on tablets and 4 on wide tablets", () => {
    expect(productColumnsForWidth(390)).toBe(2);
    expect(productColumnsForWidth(768)).toBe(3);
    expect(productColumnsForWidth(1280)).toBe(4);
  });
});

describe("sell screen wiring", () => {
  it("uses the new design system, FlashList and expo-camera scanner", () => {
    const screen = read("src/app/(app)/pos.tsx");
    expect(screen).toContain("<FlashList");
    expect(screen).toContain("keyExtractor=");
    expect(screen).toContain("renderItem=");
    expect(screen).toContain("useCallback<ListRenderItem<SellProduct>>");
    expect(screen).toContain("<ProductCard");
    expect(screen).toContain("<SearchBar");
    expect(screen).toContain("<Chip");
    expect(screen).not.toContain("<AppHeader");
    expect(screen).toContain('accessibilityLabel="Scan barcode"');
    expect(screen).toContain('accessibilityLabel="Refresh products"');
    expect(screen).toContain("<BottomSheet");
    expect(screen).toContain("<CartSummaryBar");
    expect(screen).toContain("<BarCodeScanner");
    expect(screen).toContain("Scan barcode");

    const scanner = read("src/features/sell/BarCodeScanner.tsx");
    expect(scanner).toContain("CameraView");
    expect(scanner).toContain('"code128"');
    expect(scanner).toContain('"ean13"');
    expect(scanner).toContain('"upc_a"');
    expect(scanner).toContain('"qr"');
  });

  it("keeps the catalog hook fresh and incremental", () => {
    const hooks = read("src/features/sell/hooks.ts");
    expect(hooks).toContain("staleTime: CATALOG_STALE_TIME");
    expect(hooks).toContain("refetchOnWindowFocus: true");
    expect(hooks).toContain("refetchInterval: CATALOG_BACKGROUND_REFRESH_MS");
    expect(hooks).toContain("updatedSince: since");
  });
});
