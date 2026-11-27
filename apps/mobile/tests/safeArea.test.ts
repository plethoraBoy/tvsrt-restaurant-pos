import { describe, expect, it } from "vitest";
import { MAX_BOTTOM_INSET, MAX_TOP_INSET, safeBottomInset, safeTopInset } from "@/lib/safeArea";

describe("clamped safe-area insets", () => {
  it("keeps usable insets unchanged", () => {
    expect(safeTopInset(0)).toBe(0);
    expect(safeTopInset(24)).toBe(24);
    expect(safeBottomInset(16)).toBe(16);
  });

  it("caps absurd device insets reported by some Android skins", () => {
    expect(MAX_TOP_INSET).toBeLessThanOrEqual(32);
    expect(MAX_BOTTOM_INSET).toBeLessThanOrEqual(32);
    expect(safeTopInset(187)).toBe(MAX_TOP_INSET);
    expect(safeBottomInset(240)).toBe(MAX_BOTTOM_INSET);
  });

  it("normalizes missing and negative values to zero", () => {
    expect(safeTopInset(undefined)).toBe(0);
    expect(safeBottomInset(-40)).toBe(0);
  });
});
