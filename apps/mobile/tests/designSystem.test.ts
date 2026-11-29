import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BREAKPOINTS,
  COLOR_TOKENS,
  DESIGN_TOKENS,
  ELEVATION,
  LAYOUT,
  MOTION,
  RADII,
  SPACING,
  TOUCH_TARGET,
  TYPOGRAPHY,
  type TypeStep,
} from "@/theme/tokens";

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");

const REQUIRED_COLORS = [
  "background",
  "foreground",
  "surface",
  "card",
  "primary",
  "primaryForeground",
  "border",
  "muted",
  "mutedForeground",
  "success",
  "warning",
  "danger",
] as const;

describe("design-system tokens", () => {
  it("defines every semantic colour in both light and dark themes", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const name of REQUIRED_COLORS) {
        expect(COLOR_TOKENS[mode][name]).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
    expect(COLOR_TOKENS.light.primary).not.toBe(COLOR_TOKENS.dark.primary);
    expect(COLOR_TOKENS.light.background).not.toBe(COLOR_TOKENS.light.surface);
    expect(COLOR_TOKENS.light.overlay).toBe("rgba(0, 0, 0, 0.6)");
    expect(COLOR_TOKENS.dark.overlay).toBe(COLOR_TOKENS.light.overlay);
  });

  it("uses the Service Deck spacing/radius scale with 48dp minimum touch targets", () => {
    expect(Object.values(SPACING)).toEqual([0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]);
    expect(Object.values(RADII)).toEqual([4, 6, 8]);
    expect(RADII.control).toBe(4);
    expect(RADII.panel).toBe(6);
    expect(RADII.sheet).toBe(8);
    expect(TOUCH_TARGET.min).toBe(48);
    expect(TOUCH_TARGET.keypadKey).toBeGreaterThanOrEqual(48);
    expect(SPACING[6] - SPACING[4]).toBe(8);
    expect(LAYOUT.cartPanelMinWidth).toBe(320);
    expect(LAYOUT.cartPanelWidth).toBe("34%");
    expect(LAYOUT.cartPanelMaxWidth).toBe(440);
    expect(DESIGN_TOKENS.layout).toBe(LAYOUT);
  });

  it("has a single system typeface and tabular prices", () => {
    expect(TYPOGRAPHY.typeface.loadedWithExpoFont).toBe(false);
    expect(TYPOGRAPHY.typeface.family).toBe("system");
    expect((TYPOGRAPHY.scale.price as TypeStep).tabular).toBe(true);
    expect((TYPOGRAPHY.scale["price-lg"] as TypeStep).tabular).toBe(true);
    expect((TYPOGRAPHY.scale.total as TypeStep).tabular).toBe(true);
    expect((TYPOGRAPHY.scale.body as TypeStep).tabular).toBeUndefined();
  });

  it("defines consistent elevation, motion and phone/tablet breakpoints", () => {
    expect(ELEVATION.sm).not.toBe(ELEVATION.md);
    expect(ELEVATION.md).not.toBe(ELEVATION.lg);
    expect(MOTION.pressIn).toBeLessThan(MOTION.pressOut);
    expect(BREAKPOINTS.phone).toBe(0);
    expect(BREAKPOINTS.tablet).toBe(768);
    expect(BREAKPOINTS.md).toBe(BREAKPOINTS.tablet);
    expect(DESIGN_TOKENS.color).toBe(COLOR_TOKENS);
  });
});

describe("design-system configuration", () => {
  it("follows the stable NativeWind v4 / Tailwind v3 setup", () => {
    const tailwind = read("tailwind.config.js");
    const babel = read("babel.config.js");
    const metro = read("metro.config.js");
    const css = read("global.css");
    const layout = read("src/app/_layout.tsx");
    const env = read("nativewind-env.d.ts");

    expect(tailwind).toContain('require("nativewind/preset")');
    // Short APK build trees have no workspace symlinks, so the shared preset
    // is required by relative path (see the earlier APK build fix).
    expect(tailwind).toContain('require("../../packages/configuration/src/tailwind-preset.ts")');
    expect(tailwind).toContain("darkMode");
    expect(tailwind).toContain("screens");
    expect(babel).toContain("nativewind/babel");
    expect(babel).toContain("jsxImportSource");
    expect(metro).toContain("withNativeWind");
    expect(metro).toContain("./global.css");
    expect(css).toContain("@tailwind base");
    expect(css).toContain("@tailwind components");
    expect(css).toContain("@tailwind utilities");
    expect(layout).toContain('import "../../global.css"');
    expect(env).toContain('/// <reference types="nativewind/types" />');
  });

  it("remaps list and third-party component style props", () => {
    const lists = read("src/components/design-system/lists.ts");
    expect(lists).toContain("remapProps(FlashList");
    expect(lists).toContain("ListEmptyComponentClassName");
    expect(lists).toContain("remapProps(FlashList");
    expect(lists).toContain("cssInterop(BottomSheetView");
    expect(lists).toContain("cssInterop(BottomSheetTextInput");
    expect(lists).toContain("placeholderTextColor");
  });

  it("uses gesture + reanimated feedback and safe-area aware layout", () => {
    const motion = read("src/components/design-system/motion.ts");
    expect(motion).toContain("Gesture.Tap()");
    expect(motion).toContain("withTiming");
    expect(read("src/components/design-system/primitives.tsx")).toContain("GestureDetector");
    expect(read("src/components/design-system/BottomSheet.tsx")).toContain("pb-safe");
    expect(read("src/components/design-system/Toast.tsx")).toContain("bottom-safe");
  });

  it("keeps onboarding width in the shared token layers", () => {
    expect(read("tailwind.config.js")).toContain('onboarding: "var(--onboarding-max-width, 720px)"');
    expect(read("global.css")).toContain("--onboarding-max-width: 720px;");
    for (const file of [
      "src/app/(onboarding)/connect.tsx",
      "src/app/(onboarding)/login.tsx",
    ]) {
      expect(read(file)).not.toContain("max-w-[720px]");
      expect(read(file)).toContain("max-w-onboarding");
    }
  });

  it("keeps overlay and cart sizes in the shared token layers", () => {
    const tailwind = read("tailwind.config.js");
    const css = read("global.css");
    const vars = read("src/theme/vars.ts");

    expect(tailwind).toContain('overlay: "var(--overlay, rgba(0, 0, 0, 0.6))"');
    expect(tailwind).toContain('"cart-panel": "var(--cart-panel-width, 34%)"');
    expect(tailwind).toContain('"cart-panel": "var(--cart-panel-min-width, 320px)"');
    expect(tailwind).toContain('"cart-panel": "var(--cart-panel-max-width, 440px)"');
    expect(css).toContain("--overlay: rgba(0, 0, 0, 0.6);");
    expect(css).toContain("--cart-panel-width: 34%;");
    expect(css).toContain("--cart-panel-min-width: 320px;");
    expect(css).toContain("--cart-panel-max-width: 440px;");
    expect(vars).toContain('"--overlay": palette.overlay');
  });
});

describe("Android-safe accessibility roles", () => {
  it("never uses the unsupported 'group' role that crashes React Native on Android", () => {
    const files = [
      "src/components/design-system/ProductCard.tsx",
      "src/components/design-system/NumericKeypad.tsx",
      "src/components/design-system/CartItemRow.tsx",
      "src/features/checkout/PaymentPanel.tsx",
    ];
    for (const file of files) {
      expect(read(file)).not.toContain('accessibilityRole="group"');
    }
  });
});

describe("design-system component exports", () => {
  it("re-exports every public module from the barrel", () => {
    const barrel = read("src/components/design-system/index.ts");
    for (const module of [
      "Button",
      "Input",
      "NumericKeypad",
      "SearchBar",
      "ProductCard",
      "CartItemRow",
      "BottomSheet",
      "Chip",
      "Badge",
      "Toast",
      "EmptyState",
      "Skeleton",
      "ConnectionBadge",
      "AppInput",
      "StatusBadge",
      "ConfirmationDialog",
      "AppShell",
      "primitives",
      "motion",
      "haptics",
      "lists",
    ]) {
      expect(barrel).toContain(`export * from "./${module}"`);
    }
  });

  it("each component declares a named export", () => {
    const owners: Record<string, string> = {
      Button: "Button.tsx",
      Input: "Input.tsx",
      NumericKeypad: "NumericKeypad.tsx",
      SearchBar: "SearchBar.tsx",
      ProductCard: "ProductCard.tsx",
      CartItemRow: "CartItemRow.tsx",
      BottomSheet: "BottomSheet.tsx",
      Chip: "Chip.tsx",
      Tabs: "Chip.tsx",
      Badge: "Badge.tsx",
      Toast: "Toast.tsx",
      ToastProvider: "Toast.tsx",
      useToast: "Toast.tsx",
      EmptyState: "EmptyState.tsx",
      Skeleton: "Skeleton.tsx",
      SkeletonCard: "Skeleton.tsx",
      SkeletonRow: "Skeleton.tsx",
      ConnectionBadge: "ConnectionBadge.tsx",
      StatusBadge: "StatusBadge.tsx",
      ConfirmationDialog: "ConfirmationDialog.tsx",
      AppInput: "AppInput.tsx",
      AppHeader: "AppShell.tsx",
      AppFooterNav: "AppShell.tsx",
      AppCard: "AppShell.tsx",
      LoadingState: "AppShell.tsx",
      ErrorState: "AppShell.tsx",
      PressableScale: "primitives.tsx",
    };
    for (const [symbol, file] of Object.entries(owners)) {
      expect(read(`src/components/design-system/${file}`)).toMatch(new RegExp(`export (function|const|interface) ${symbol}`));
    }
  });

  it("declares accessible states and minimum targets on core controls", () => {
    const button = read("src/components/design-system/Button.tsx");
    expect(button).toContain('accessibilityRole="button"');
    expect(button).toContain("accessibilityState");
    expect(button).toContain("disabled:opacity-disabled");
    expect(button).toContain("hover:");
    expect(button).toContain("focus:");
    expect(button).toContain("min-h-12");

    const card = read("src/components/design-system/ProductCard.tsx");
    expect(card).toContain("tabular-nums");
    expect(card).toContain("h-12");

    const cart = read("src/components/design-system/CartItemRow.tsx");
    expect(cart).toContain("min-h-12 min-w-12");
    expect(cart).toContain("tabular-nums");
  });

  it("maps semantic status states to badge tones", () => {
    const status = read("src/components/design-system/StatusBadge.tsx");
    for (const key of ["online", "offline", "pending", "syncing", "synced", "conflict"]) {
      expect(status).toContain(`${key}:`);
    }
    expect(status).toContain('accessibilityLabel={accessibilityLabel ?? `Status: ${style.label}`}');
    expect(status).toContain("<Badge");
  });

  it("makes the confirmation dialog native and back-closeable", () => {
    const dialog = read("src/components/design-system/ConfirmationDialog.tsx");
    expect(dialog).toContain('<Modal');
    expect(dialog).toContain("onRequestClose={onCancel}");
    expect(dialog).toContain('accessibilityRole="alert"');
    expect(dialog).toContain('accessibilityRole="button"');
    expect(dialog).toContain('variant="outline"');
    expect(dialog).toContain('variant={tone}');
    expect(dialog).toContain("bg-overlay");
    expect(dialog).not.toContain("bg-black/");
  });

  it("relies on the single global toast provider", () => {
    for (const route of ["src/app/(app)/checkout.tsx", "src/app/(app)/pos.tsx"]) {
      expect(read(route)).not.toContain("ToastProvider");
    }
  });
});
