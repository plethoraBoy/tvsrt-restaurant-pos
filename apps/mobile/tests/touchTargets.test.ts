import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");

describe("mobile touch targets", () => {
  it("uses at least 48x48 stepper buttons and keeps hitSlop", () => {
    const cart = read("src/components/design-system/CartItemRow.tsx");
    expect(cart).toContain("min-h-12 min-w-12");
    expect(cart).toContain("accessibilityRole=\"button\"");
    const primitives = read("src/components/design-system/primitives.tsx");
    expect(primitives).toContain("hitSlop = 4");
  });

  it("uses tokenized field and tablet cart dimensions", () => {
    const input = read("src/components/design-system/Input.tsx");
    expect(input).toContain("min-h-primary");
    expect(input).not.toContain("min-h-[52px]");

    const pos = read("src/app/(app)/pos.tsx");
    expect(pos).toContain("min-w-cart-panel w-cart-panel max-w-cart-panel");
    expect(pos).not.toContain("min-w-[320px]");
    expect(pos).not.toContain("w-[34%]");
    expect(pos).not.toContain("max-w-[440px]");
  });

  it("new design-system keypad keys are at least 56x56", () => {
    const keypad = read("src/components/design-system/NumericKeypad.tsx");
    expect(keypad).toContain("min-h-14 min-w-14");
    expect(keypad).toContain("haptic=\"selection\"");
    expect(keypad).toContain("accessibilityRole=\"button\"");
  });

  it("bottom sheet applies bottom safe area", () => {
    const sheet = read("src/components/design-system/BottomSheet.tsx");
    expect(sheet).toContain("pb-safe");
    expect(sheet).toContain("handleIndicatorStyle");
  });

  it("shell applies clamped top and bottom insets", () => {
    const shell = read("src/app/(app)/_layout.tsx");
    expect(shell).toContain("useClampedSafeAreaInsets");
    expect(shell).toContain("topInset={safeArea.top}");
    expect(shell).toContain("bottomInset={safeArea.bottom}");
  });

  it("enables Hermes for Android and iOS", () => {
    const app = JSON.parse(read("app.json")) as {
      expo: { plugins: (string | [string, Record<string, { enableHermes?: boolean }>])[] };
    };
    const plugin = app.expo.plugins.find((entry) => Array.isArray(entry) && entry[0] === "expo-build-properties");
    expect(plugin).toBeDefined();
    const config = (plugin as [string, Record<string, { enableHermes?: boolean }>])[1];
    expect(config.android.enableHermes).toBe(true);
    expect(config.ios.enableHermes).toBe(true);
  });

  it("new ProductCard uses Android image resizing and graceful fallback", () => {
    const card = read("src/components/design-system/ProductCard.tsx");
    expect(card).toContain('resizeMethod="resize"');
    expect(card).toContain("imageFailed");
    expect(card).toContain("placeholder");
  });

  it("shares the Tailwind preset from configuration", () => {
    const tailwind = read("tailwind.config.js");
    expect(tailwind).toContain('require("../../packages/configuration/src/tailwind-preset.ts")');
    expect(tailwind).toContain('require("nativewind/preset")');
  });
});
