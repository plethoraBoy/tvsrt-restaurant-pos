import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  COMPONENTS,
  COMPONENT_CATEGORIES,
  componentCssVars,
} from "@/lib/theme/componentRegistry";
import { calculateContrastRatio } from "@/lib/theme/color";
import {
  DEFAULT_THEME_BUILDER_CONFIG,
  applyThemeBuilder,
  getThemePreviewVariables,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";

beforeEach(() => {
  localStorage.clear();
  act(() => {
    useThemeBuilderStore.setState({ previewConfig: null, previewLibrary: null });
    useThemeBuilderStore.getState().reset();
  });
  document.documentElement.style.cssText = "";
  delete document.documentElement.dataset.toastPosition;
  delete document.documentElement.dataset.builderAppearance;
});

describe("theme component token groups", () => {
  it("maps every shared preview component into exactly one registry category", () => {
    const componentIds = new Set(COMPONENTS.map((component) => component.id));
    const groupedIds = new Set<string>();

    for (const category of COMPONENT_CATEGORIES) {
      const members = COMPONENTS.filter((component) => component.category === category.id);
      expect(members.length).toBeGreaterThan(0);
      for (const component of members) {
        expect(componentIds.has(component.id)).toBe(true);
        expect(groupedIds.has(component.id)).toBe(false);
        expect(componentCssVars(component.id).length).toBeGreaterThan(0);
        groupedIds.add(component.id);
      }
    }

    expect([...groupedIds].sort()).toEqual([...componentIds].sort());
  });

  it("keeps component variables scoped to the edited component and mode", () => {
    const before = getThemePreviewVariables(useThemeBuilderStore.getState().config, "dark");

    act(() => {
      useThemeBuilderStore
        .getState()
        .setComponentProperty("toast", "successBackground", "dark", "#112233");
    });

    const after = getThemePreviewVariables(useThemeBuilderStore.getState().config, "dark");
    const feedbackVariables = new Set(
      COMPONENTS.filter((component) => component.category === "feedback").flatMap((component) =>
        componentCssVars(component.id)
      )
    );

    expect(after["--toast-success-bg"]).toBe("#112233");
    expect(after["--button-primary-bg"]).toBe(before["--button-primary-bg"]);
    for (const [key, value] of Object.entries(before)) {
      if (feedbackVariables.has(key)) continue;
      expect(after[key]).toBe(value);
    }

    act(() => applyThemeBuilder(useThemeBuilderStore.getState().config, "dark"));
    expect(document.documentElement.style.getPropertyValue("--toast-success-bg")).toBe("#112233");
  });

  it("propagates global token changes into consumed CSS variables", () => {
    act(() => {
      useThemeBuilderStore.getState().update((current) => ({
        ...current,
        buttonRadius: 18,
        cardRadius: 22,
        typography: { ...current.typography, h1: 42 },
        tables: { ...current.tables, radius: 14 },
        badges: { ...current.badges, toastAnimation: "fade" },
      }));
    });

    const config = useThemeBuilderStore.getState().config;
    expect(config.buttonRadius).toBe(18);
    expect(config.cardRadius).toBe(22);

    act(() => applyThemeBuilder(config, "light"));

    const style = document.documentElement.style;
    expect(style.getPropertyValue("--theme-button-radius")).toBe("18px");
    expect(style.getPropertyValue("--theme-card-radius")).toBe("22px");
    expect(style.getPropertyValue("--theme-font-size-h1")).toBe("42px");
    expect(style.getPropertyValue("--font-size-caption")).toContain("--theme-font-size-small");
    expect(style.getPropertyValue("--theme-table-radius")).toBe("14px");
    // Component variables without an explicit override stay in the stylesheet,
    // where they already chain to these global tokens; painting defaults inline
    // used to shadow the global controls.
    expect(style.getPropertyValue("--table-radius")).toBe("");
    expect(style.getPropertyValue("--dropdown-background")).toBe("");
    expect(style.getPropertyValue("--toast-animation")).toBe("");
    expect(style.getPropertyValue("--theme-toast-animation")).toBe("studioFadeIn");
    expect(style.getPropertyValue("--theme-button-success-text")).toBe("var(--toast-success-text)");
  });

  it("keeps dark primary text and primary buttons readable", () => {
    const config = DEFAULT_THEME_BUILDER_CONFIG;
    act(() => applyThemeBuilder(config, "dark"));

    const style = document.documentElement.style;
    const primary = style.getPropertyValue("--primary");
    const contrast = style.getPropertyValue("--primary-contrast");

    expect(primary).toBe(config.colors.dark.buttonPrimary);
    expect(calculateContrastRatio(contrast, primary)).toBeGreaterThanOrEqual(4.5);
    expect(calculateContrastRatio(contrast, config.colors.dark.buttonPrimary)).toBeGreaterThanOrEqual(4.5);
  });

  it("paints explicit component overrides after global alias tokens", () => {
    const config = structuredClone(DEFAULT_THEME_BUILDER_CONFIG);
    config.components = {
      button: { light: { radius: 18 }, dark: {} },
    };
    act(() => applyThemeBuilder(config, "light"));

    const style = document.documentElement.style;
    expect(style.getPropertyValue("--button-primary-radius")).toBe("18px");
    expect(style.getPropertyValue("--primary")).toBe(config.colors.light.primary);
  });

  it("does not emit dead variables that no shared component consumes", () => {
    act(() => applyThemeBuilder(DEFAULT_THEME_BUILDER_CONFIG, "light"));

    const style = document.documentElement.style;
    for (const deadKey of [
      "--theme-animation-intensity",
      "--theme-dashboard-columns",
      "--theme-icon-radius",
      "--theme-section-width",
      "--theme-surface-elevation",
      "--theme-vertical-rhythm",
    ]) {
      expect(style.getPropertyValue(deadKey)).toBe("");
    }
  });
});
