import { describe, expect, it } from "vitest";
import { SKYVIEW_THEMES, SKYVIEW_TOKENS } from "@restaurant-pos/configuration";
import {
  applyMediaOverlay,
  autoFixThemeContrast,
  calculateContrastRatio,
  calculateRelativeLuminance,
  evaluateMediaContrast,
  generateAccessibleColor,
  getAccessibleTextColor,
  mixHex,
  parseColorStops,
  suggestMediaOverlayOpacity,
  validateComponentStates,
  validateThemeTokens,
  validateWCAGContrast,
} from "@/lib/theme/color";
import { DEFAULT_THEME_BUILDER_CONFIG } from "@/store/themeBuilderStore";

describe("theme color engine", () => {
  it("calculates real relative luminance and WCAG contrast ratios", () => {
    expect(calculateRelativeLuminance("#000000")).toBe(0);
    expect(calculateRelativeLuminance("#ffffff")).toBeCloseTo(1, 5);
    expect(calculateContrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(calculateContrastRatio("#ffffff", "#ffffff")).toBe(1);
    expect(calculateContrastRatio("#4f46e5", "#ffffff")).toBeCloseTo(6.29, 1);
  });

  it("keeps the light sidebar readable across base, active and hover surfaces", () => {
    for (const mode of ["light", "dark"] as const) {
      const colors = DEFAULT_THEME_BUILDER_CONFIG.colors[mode];
      const hover = mixHex(colors.sidebarActive, colors.navigation, 0.28);

      const tokens = SKYVIEW_THEMES[mode];
      expect(colors.sidebar).toBe(tokens.card);
      expect(colors.navigation).toBe(tokens.card);
      expect(colors.sidebarForeground).toBe(tokens.foreground);
      expect(colors.sidebarMuted).toBe(tokens.muted);
      expect(colors.sidebarActive).toBe(tokens.primarySubtle);
      expect(colors.sidebarBorder).toBe(
        mode === "light" ? SKYVIEW_TOKENS.color.neutral[500] : SKYVIEW_TOKENS.color.neutral[400],
      );
      expect(colors.sidebarIcon).toBe(tokens.muted);
      expect(colors.sidebarIndicator).toBe(tokens.primary);

      for (const background of [colors.sidebar, hover, colors.sidebarActive]) {
        expect(calculateContrastRatio(colors.sidebarForeground, background)).toBeGreaterThanOrEqual(7);
        expect(calculateContrastRatio(colors.sidebarMuted, background)).toBeGreaterThanOrEqual(4.5);
        expect(calculateContrastRatio(colors.sidebarIcon, background)).toBeGreaterThanOrEqual(3);
      }

      expect(calculateContrastRatio(colors.sidebarBorder, colors.sidebar)).toBeGreaterThanOrEqual(3);
      expect(calculateContrastRatio(colors.sidebarIndicator, colors.sidebarActive)).toBeGreaterThanOrEqual(3);
    }
  });

  it("applies AA and AAA thresholds for text, large text and UI", () => {
    const aaText = validateWCAGContrast("#767676", "#ffffff", "text", "AA");
    expect(aaText.ratio).toBeGreaterThanOrEqual(4.5);
    expect(aaText.aa).toBe(true);
    expect(aaText.aaa).toBe(false);
    expect(aaText.pass).toBe(true);

    const aaaText = validateWCAGContrast("#595959", "#ffffff", "text", "AAA");
    expect(aaaText.ratio).toBeGreaterThanOrEqual(7);
    expect(aaaText.aaa).toBe(true);
    expect(aaaText.pass).toBe(true);

    const largeText = validateWCAGContrast("#767676", "#ffffff", "large", "AA");
    expect(largeText.required).toBe(3);
    expect(largeText.pass).toBe(true);

    const ui = validateWCAGContrast("#767676", "#ffffff", "ui", "AA");
    expect(ui.required).toBe(3);
    expect(ui.pass).toBe(true);
  });

  it("generates accessible foregrounds with minimal changes", () => {
    expect(getAccessibleTextColor("#4f46e5", { target: 4.5 })).toBe("#ffffff");

    const fixed = generateAccessibleColor("#777777", "#ffffff", 4.5);
    expect(calculateContrastRatio(fixed, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(fixed).not.toBe("#777777");

    const alreadyValid = generateAccessibleColor("#000000", "#ffffff", 4.5);
    expect(alreadyValid).toBe("#000000");
  });

  it("validates and minimally repairs theme token pairs", () => {
    const colors = {
      ...DEFAULT_THEME_BUILDER_CONFIG.colors.light,
      foreground: "#777777",
      textSecondary: "#777777",
    };

    const findings = validateThemeTokens(colors, "AA");
    expect(findings.length).toBeGreaterThan(30);
    expect(findings.find((finding) => finding.id === "body")).toBeDefined();
    expect(findings.find((finding) => finding.id === "focus-ring")).toBeDefined();

    const fixed = autoFixThemeContrast(colors, "AA", "text");
    expect(fixed.changes.length).toBeGreaterThan(0);
    expect(
      calculateContrastRatio(fixed.colors.foreground, fixed.colors.card)
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      calculateContrastRatio(fixed.colors.textSecondary, fixed.colors.card)
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("reports failing pairs differently for AA and AAA targets", () => {
    const colors = {
      ...DEFAULT_THEME_BUILDER_CONFIG.colors.light,
      textSecondary: "#767676",
    };

    const aa = validateThemeTokens(colors, "AA").find(
      (finding) => finding.id === "secondary-text"
    );
    const aaa = validateThemeTokens(colors, "AAA").find(
      (finding) => finding.id === "secondary-text"
    );

    expect(aa?.pass).toBe(true);
    expect(aa?.status).toBe("pass");
    expect(aaa?.pass).toBe(false);
    expect(aaa?.status).toBe("warning");
  });

  it("validates button hover and active component states", () => {
    const findings = validateComponentStates(
      DEFAULT_THEME_BUILDER_CONFIG.colors.light,
      "AA"
    );
    expect(findings).toHaveLength(5);
    expect(findings.map((finding) => finding.id)).toEqual([
      "primary-button",
      "primary-button-hover",
      "secondary-button",
      "secondary-button-hover",
      "secondary-button-active",
    ]);
  });

  it("evaluates the hardest area of gradients and images", () => {
    const stops = parseColorStops("#ffffff, #767676 #000000");
    expect(stops).toEqual(["#ffffff", "#767676", "#000000"]);

    const worst = evaluateMediaContrast("#ffffff", stops, "text", "AA");
    expect(worst?.sourceBackground).toBe("#ffffff");
    expect(worst?.ratio).toBe(1);
    expect(worst?.pass).toBe(false);

    const overlay = { enabled: true, color: "#000000", opacity: 100 };
    expect(applyMediaOverlay("#ffffff", overlay)).toBe("#000000");
    const protectedFinding = evaluateMediaContrast("#ffffff", stops, "text", "AA", overlay);
    expect(protectedFinding?.pass).toBe(true);
    expect(calculateContrastRatio("#ffffff", protectedFinding!.background)).toBeGreaterThanOrEqual(4.5);
  });

  it("suggests the smallest overlay opacity that passes every area", () => {
    const suggestion = suggestMediaOverlayOpacity(
      ["#ffffff", "#000000"],
      "#ffffff",
      "AA",
      "#000000"
    );
    expect(suggestion.passes).toBe(true);
    expect(suggestion.opacity).toBeGreaterThan(0);
    expect(suggestion.opacity).toBeLessThanOrEqual(100);
    expect(suggestion.finding?.pass).toBe(true);

    const easy = suggestMediaOverlayOpacity(["#000000"], "#ffffff", "AA", "#000000");
    expect(easy.opacity).toBe(0);

    const impossible = suggestMediaOverlayOpacity(
      ["#ffffff"],
      "#ffffff",
      "AA",
      "#ffffff"
    );
    expect(impossible.passes).toBe(false);
    expect(impossible.opacity).toBe(100);
  });
});
