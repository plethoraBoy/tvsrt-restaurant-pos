import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  COMPONENTS,
  MISSING_COMPONENTS,
  collectResolvedComponentAttributes,
  collectResolvedComponentVariables,
  getComponentDefinition,
} from "@/lib/theme/componentRegistry";
import { THEME_PRESETS } from "@/lib/theme/themePresets";
import {
  DEFAULT_THEME_BUILDER_CONFIG,
  THEME_BUILDER_CONFIG_VERSION,
  applyThemeBuilder,
  getComponentPropertyValue,
  getThemePreviewAttributes,
  getThemePreviewVariables,
  hasComponentOverride,
  sanitizeThemeBuilderConfig,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";

beforeEach(() => {
  localStorage.clear();
  act(() => {
    useThemeBuilderStore.setState({ previewConfig: null });
    useThemeBuilderStore.getState().reset();
  });
});

describe("component registry", () => {
  it("registers only shared components with the required families and states", () => {
    expect(COMPONENTS).toHaveLength(36);
    expect(new Set(COMPONENTS.map((component) => component.category)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(COMPONENTS.map((component) => component.id)).size).toBe(COMPONENTS.length);

    const button = getComponentDefinition("button");
    const card = getComponentDefinition("card");
    const input = getComponentDefinition("input");
    const toast = getComponentDefinition("toast");
    const modal = getComponentDefinition("modal");
    const table = getComponentDefinition("table");

    expect(button.states).toEqual(["normal", "hover", "focus", "active", "disabled", "loading"]);
    expect(button.properties.map((property) => property.key)).toEqual(
      expect.arrayContaining([
        "radius",
        "height",
        "background",
        "textColor",
        "borderColor",
        "shadow",
        "hoverBackground",
        "focusRing",
        "activeBackground",
        "disabledBackground",
        "iconGap",
      ])
    );
    expect(card.properties.map((property) => property.key)).toEqual(
      expect.arrayContaining([
        "radius",
        "padding",
        "background",
        "text",
        "borderColor",
        "opacity",
        "shadow",
        "headerBackground",
        "footerBackground",
        "hoverEffect",
      ])
    );
    expect(input.properties.map((property) => property.key)).toEqual(
      expect.arrayContaining([
        "radius",
        "height",
        "paddingX",
        "background",
        "text",
        "placeholder",
        "border",
        "focusBorder",
        "errorBorder",
        "successBorder",
        "width",
        "fontSize",
        "iconColor",
      ])
    );
    expect(toast.properties.map((property) => property.key)).toEqual(
      expect.arrayContaining([
        "successBackground",
        "errorBackground",
        "warningBackground",
        "infoBackground",
        "successText",
        "errorText",
        "warningText",
        "infoText",
        "successIcon",
        "errorIcon",
        "warningIcon",
        "infoIcon",
        "border",
        "radius",
        "shadow",
        "width",
        "padding",
        "position",
        "animation",
        "duration",
        "closeButton",
        "progress",
        "action",
      ])
    );
    expect(modal.properties.map((property) => property.key)).toEqual(
      expect.arrayContaining([
        "background",
        "text",
        "headerBackground",
        "footerBackground",
        "borderColor",
        "radius",
        "width",
        "maxWidth",
        "padding",
        "shadow",
        "backdrop",
        "backdropOpacity",
        "animation",
      ])
    );
    expect(table.states).toEqual(
      expect.arrayContaining(["default", "hoverRow", "selectedRow", "striped", "loading", "empty", "error"])
    );
    expect(MISSING_COMPONENTS.length).toBeGreaterThan(0);
  });

  it("defines all seven theme presets", () => {
    expect(THEME_PRESETS.map((preset) => preset.name)).toEqual([
      "Balanced",
      "Professional Blue",
      "Modern Minimal",
      "Dark Enterprise",
      "Soft Neutral",
      "High Contrast",
      "Custom Theme",
    ]);
  });
});

describe("component theme overrides", () => {
  it("keeps component properties sparse, typed and mode-isolated", () => {
    expect(DEFAULT_THEME_BUILDER_CONFIG.version).toBe(THEME_BUILDER_CONFIG_VERSION);
    expect(DEFAULT_THEME_BUILDER_CONFIG.components).toEqual({});

    act(() => useThemeBuilderStore.getState().setComponentProperty("button", "radius", "light", 18));
    act(() => useThemeBuilderStore.getState().setComponentProperty("button", "height", "dark", 48));

    const config = useThemeBuilderStore.getState().config;
    expect(getComponentPropertyValue(config, "button", "light", "radius")).toBe(18);
    expect(getComponentPropertyValue(config, "button", "dark", "radius")).toBe(10);
    expect(getComponentPropertyValue(config, "button", "dark", "height")).toBe(48);
    expect(hasComponentOverride(config, "button", "light", "height")).toBe(false);

    const light = collectResolvedComponentVariables(config.components, "light");
    const dark = collectResolvedComponentVariables(config.components, "dark");
    expect(light["--button-primary-radius"]).toBe("18px");
    expect(dark["--button-primary-radius"]).toBe("var(--theme-button-radius, var(--radius-md))");
    expect(dark["--button-height"]).toBe("48px");
  });

  it("does not leak one component's variables into another family", () => {
    act(() => useThemeBuilderStore.getState().setComponentProperty("button", "radius", "light", 24));
    act(() =>
      useThemeBuilderStore
        .getState()
        .setComponentProperty("toast", "successBackground", "light", "#112233")
    );

    const variables = getThemePreviewVariables(useThemeBuilderStore.getState().config, "light");
    expect(variables["--button-primary-radius"]).toBe("24px");
    expect(variables["--toast-success-bg"]).toBe("#112233");
    expect(variables["--card-radius"]).not.toBe("24px");
    expect(variables["--toast-error-bg"]).not.toBe("#112233");
    expect(variables["--input-radius"]).not.toBe("24px");
  });

  it("supports individual, per-mode and full component resets", () => {
    act(() => useThemeBuilderStore.getState().setComponentProperty("button", "radius", "light", 18));
    act(() => useThemeBuilderStore.getState().setComponentProperty("button", "radius", "dark", 22));

    act(() => useThemeBuilderStore.getState().copyComponentMode("button", "light", "dark"));
    expect(useThemeBuilderStore.getState().config.components.button?.dark.radius).toBe(18);

    act(() =>
      useThemeBuilderStore.getState().resetComponentProperty("button", "radius", "light")
    );
    expect(hasComponentOverride(useThemeBuilderStore.getState().config, "button", "light", "radius")).toBe(
      false
    );
    expect(hasComponentOverride(useThemeBuilderStore.getState().config, "button", "dark", "radius")).toBe(
      true
    );

    act(() => useThemeBuilderStore.getState().resetComponent("button"));
    expect(useThemeBuilderStore.getState().config.components).toEqual({});
  });

  it("exposes resolved preview attributes and variables for both modes", () => {
    act(() =>
      useThemeBuilderStore.getState().setComponentProperty("toast", "position", "dark", "bottom-left")
    );
    const config = useThemeBuilderStore.getState().config;

    expect(getThemePreviewAttributes(config, "light")["data-toast-position"]).toBe("top-right");
    expect(getThemePreviewAttributes(config, "dark")["data-toast-position"]).toBe("bottom-left");
    expect(collectResolvedComponentAttributes(config.components, "dark")["data-toast-position"]).toBe(
      "bottom-left"
    );
    expect(getThemePreviewVariables(config, "dark")["--toast-success-bg"]).toBe(
      "var(--success-bg)"
    );
  });

  it("clears stale component overrides when the active mode changes", () => {
    act(() =>
      useThemeBuilderStore
        .getState()
        .setComponentProperty("toast", "position", "light", "bottom-right")
    );
    act(() => applyThemeBuilder(useThemeBuilderStore.getState().config, "light"));
    expect(document.documentElement.dataset.toastPosition).toBe("bottom-right");

    act(() => applyThemeBuilder(useThemeBuilderStore.getState().config, "dark"));
    expect(document.documentElement.dataset.toastPosition).toBe("top-right");
  });

  it("migrates legacy configs and drops unknown component overrides", () => {
    const migrated = sanitizeThemeBuilderConfig({
      cardRadius: 12,
      colors: { light: { primary: "#123456" } },
      components: {
        button: { light: { radius: 18, bogus: 99 }, dark: { radius: "not-a-number" } },
        notAComponent: { light: { radius: 4 } },
      },
    });

    expect(migrated.version).toBe(THEME_BUILDER_CONFIG_VERSION);
    expect(migrated.cardRadius).toBe(12);
    expect(migrated.components.button?.light).toEqual({ radius: 18 });
    expect(migrated.components.button?.dark).toEqual({ radius: 10 });
    expect(migrated.components).not.toHaveProperty("notAComponent");
  });

  it("drives Tabs alignment through data-align and keeps the capsule pill", () => {
    const tabs = getComponentDefinition("tabs");
    const alignment = tabs.properties.find((property) => property.key === "alignment");
    expect(alignment?.attribute).toBe("data-align");
    expect(alignment?.cssVar).toBeUndefined();

    const rail = tabs.properties.find((property) => property.key === "radius");
    const pill = tabs.properties.find((property) => property.key === "tabRadius");
    expect(rail?.cssVar).toBe("--tabs-radius");
    expect(rail?.defaultValue).toBe(999);
    expect(pill?.cssVar).toBe("--tabs-tab-radius");
    expect(pill?.defaultValue).toBe(999);

    act(() => useThemeBuilderStore.getState().setComponentProperty("tabs", "alignment", "light", "center"));
    const attributes = getThemePreviewAttributes(useThemeBuilderStore.getState().config, "light");
    expect(attributes["data-align"]).toBe("center");
    // The same designer edit must also feed the production global override.
    const resolved = collectResolvedComponentAttributes(
      useThemeBuilderStore.getState().config.components,
      "light"
    );
    expect(resolved["data-tabs-alignment"]).toBe("center");

    const variables = getThemePreviewVariables(useThemeBuilderStore.getState().config, "light");
    expect(variables["--tabs-radius"]).toBe("999px");
    expect(variables["--tabs-tab-radius"]).toBe("999px");
    expect(variables["--tabs-alignment"]).toBeUndefined();
  });

  it("registers vertical tabs as a separate component from the horizontal Tabs", () => {
    const horizontal = getComponentDefinition("tabs");
    const vertical = getComponentDefinition("verticalTabs");
    expect(horizontal.label).toBe("Tabs");
    expect(horizontal.properties.some((property) => property.key === "orientation")).toBe(false);
    expect(vertical.label).toBe("Vertical tabs");
    expect(vertical.category).toBe("navigation");

    const rowRadius = vertical.properties.find((property) => property.key === "tabRadius");
    expect(rowRadius?.cssVar).toBe("--vertical-tabs-row-radius");

    act(() =>
      useThemeBuilderStore
        .getState()
        .setComponentProperty("verticalTabs", "tabRadius", "light", 12)
    );
    const variables = collectResolvedComponentVariables(
      useThemeBuilderStore.getState().config.components,
      "light"
    );
    expect(variables["--vertical-tabs-row-radius"]).toBe("12px");
  });

  it("keeps every pixel-based component control in a 0–99 px range", () => {
    const pixelProperties = COMPONENTS.flatMap((component) => component.properties).filter(
      (property) => property.type === "number" && (property.unit ?? "px") === "px",
    );
    expect(pixelProperties.length).toBeGreaterThan(0);
    for (const property of pixelProperties) {
      expect(property.min, `${property.key} min`).toBe(0);
      expect(property.max, `${property.key} max`).toBe(99);
    }

    const switchWidth = getComponentDefinition("switch").properties.find(
      (property) => property.key === "width",
    );
    expect(switchWidth?.min).toBe(0);
    expect(switchWidth?.max).toBe(99);
  });

  it("exposes an explicit-only root marker that is empty until the user saves an override", () => {
    const tabsDefinition = getComponentDefinition("tabs");
    const marker = tabsDefinition.properties.find((property) => property.key === "alignmentOverride");
    expect(marker?.attribute).toBe("data-tabs-alignment");
    expect(marker?.defaultValue).toBe("");
    expect(marker?.internal).toBe(true);

    const before = collectResolvedComponentAttributes(
      DEFAULT_THEME_BUILDER_CONFIG.components,
      "light"
    );
    expect(before["data-align"]).toBe("start");
    expect(before["data-tabs-alignment"]).toBe("");

    act(() =>
      useThemeBuilderStore.getState().setComponentProperty("tabs", "alignmentOverride", "light", "end")
    );
    const after = collectResolvedComponentAttributes(
      useThemeBuilderStore.getState().config.components,
      "light"
    );
    expect(after["data-tabs-alignment"]).toBe("end");

    act(() => applyThemeBuilder(useThemeBuilderStore.getState().config, "light"));
    expect(document.documentElement.dataset.tabsAlignment).toBe("end");
    // The registry default is still painted on the root; Tabs ignores it.
    expect(document.documentElement.dataset.align).toBe("start");
  });

  it("restores defaults and applies built-in presets", () => {
    act(() =>
      useThemeBuilderStore.getState().update((current) => ({ ...current, themeName: "Temporary" }))
    );
    act(() => useThemeBuilderStore.getState().applyPreset("dark-enterprise"));
    expect(useThemeBuilderStore.getState().config.themeName).toBe("Dark Enterprise");
    expect(useThemeBuilderStore.getState().config.appearance).toBe("dark");

    act(() => useThemeBuilderStore.getState().reset());
    expect(useThemeBuilderStore.getState().config.themeName).toBe(
      DEFAULT_THEME_BUILDER_CONFIG.themeName
    );
    expect(useThemeBuilderStore.getState().config.appearance).toBe(
      DEFAULT_THEME_BUILDER_CONFIG.appearance
    );
  });
});
