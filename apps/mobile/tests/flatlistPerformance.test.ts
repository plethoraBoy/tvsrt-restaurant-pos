import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");
const exists = (relative: string) => fs.existsSync(path.join(mobileRoot, relative));

const REMOVED_LEGACY_SCREENS = [
  "src/app/(app)/menu.tsx",
  "src/app/(app)/staff.tsx",
  "src/app/(app)/notifications.tsx",
] as const;

const NEW_THIN_ROUTES = [
  "src/app/(app)/cart.tsx",
  "src/app/(app)/profile.tsx",
  "src/app/(app)/dashboard.tsx",
  "src/app/(app)/kitchen.tsx",
  "src/app/(app)/inventory.tsx",
  "src/app/(app)/tables.tsx",
  "src/app/(app)/customers.tsx",
] as const;

const VIRTUALIZED_FEATURES = [
  "src/features/sell/components/CartPanel.tsx",
  "src/features/orders/OrdersScreenContent.tsx",
  "src/features/products/ProductsScreenContent.tsx",
  "src/features/shift/ShiftScreenContent.tsx",
] as const;

describe("mobile long lists use virtualized rows", () => {
  it("new Sell screen uses FlashList with stable memoized rows", () => {
    const source = read("src/app/(app)/pos.tsx");
    expect(source).toContain("<FlashList");
    expect(source).toContain("keyExtractor=");
    expect(source).toContain("numColumns=");
    expect(source).toContain("renderItem=");
    expect(source).toContain("useCallback(");
    expect(source).toContain("memo(function");
  });

  for (const file of REMOVED_LEGACY_SCREENS) {
    it(`${file} is removed`, () => {
      expect(exists(file)).toBe(false);
    });
  }

  for (const file of NEW_THIN_ROUTES) {
    it(`${file} is a thin adapter with no legacy styling`, () => {
      const source = read(file);
      expect(source).not.toContain("StyleSheet.create");
      expect(source).not.toContain("useAppTheme");
      expect(source.length).toBeLessThan(1200);
    });
  }

  for (const file of VIRTUALIZED_FEATURES) {
    it(`${file} renders virtualized rows`, () => {
      const source = read(file);
      expect(source).toContain("<FlashList");
      expect(source).toContain("keyExtractor=");
      expect(source).toContain("renderItem=");
      expect(source).not.toContain("accessibilityRole=\"group\"");
    });
  }

  it("new Sell screen does not map products or cart lines into views", () => {
    const source = read("src/app/(app)/pos.tsx");
    expect(source).not.toContain("visibleItems.map((item) => (");
    expect(source).not.toContain("cart.lines.map((line) => (");
  });

  it("new Sell screen memoizes derived arrays", () => {
    const pos = read("src/app/(app)/pos.tsx");
    expect(pos).toContain("const categoryOptions = useMemo(");
    expect(pos).toContain("const visibleProducts = useMemo(");
    expect(pos).toContain("const totals = useMemo(");
  });
});
