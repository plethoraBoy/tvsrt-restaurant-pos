import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveTheme, useThemeModeAuthority, useThemeStore } from "@/store/themeStore";
import {
  DEFAULT_THEME_BUILDER_CONFIG,
  applyThemeBuilder,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

function ModeProbe() {
  const { preference, resolvedMode } = useThemeModeAuthority();
  return <output data-testid="authority">{`${preference}:${resolvedMode}`}</output>;
}

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  act(() => {
    useThemeStore.setState({ theme: "system" });
    useThemeBuilderStore.setState({ hydrated: false, previewConfig: null, previewLibrary: null });
    useThemeBuilderStore.getState().reset();
  });
});

describe("theme mode authority", () => {
  it("is the only source of light/dark/system preference", () => {
    render(<ModeProbe />);
    expect(screen.getByTestId("authority").textContent).toBe("light:light");

    act(() => useThemeBuilderStore.getState().setAppearance("dark"));
    expect(useThemeStore.getState().theme).toBe("dark");
    expect(useThemeBuilderStore.getState().config.appearance).toBe("dark");
    expect(screen.getByTestId("authority").textContent).toBe("dark:dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("routes presets and saved themes through the authority", () => {
    act(() => useThemeBuilderStore.getState().setAppearance("light"));
    const savedId = useThemeBuilderStore.getState().saveTheme("Light saved theme");
    expect(savedId).not.toBeNull();

    act(() => useThemeBuilderStore.getState().applyPreset("dark-enterprise"));
    expect(useThemeStore.getState().theme).toBe("dark");
    expect(useThemeBuilderStore.getState().config.appearance).toBe("dark");

    act(() => useThemeBuilderStore.getState().setAppearance("system"));
    act(() => useThemeBuilderStore.getState().applyPreset("balanced"));
    expect(useThemeStore.getState().theme).toBe("light");
    expect(useThemeBuilderStore.getState().config.appearance).toBe("light");

    act(() => useThemeBuilderStore.getState().setAppearance("dark"));
    act(() => useThemeBuilderStore.getState().applySavedTheme(savedId!));
    expect(useThemeStore.getState().theme).toBe("light");
    expect(useThemeBuilderStore.getState().config.appearance).toBe("light");
  });

  it("does not let builder token application overwrite the mode attribute", () => {
    act(() => useThemeStore.getState().setTheme("light"));
    expect(document.documentElement.dataset.theme).toBe("light");

    act(() => applyThemeBuilder(DEFAULT_THEME_BUILDER_CONFIG, "dark"));

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.builderAppearance).toBe("delegated-to-theme-store");
    expect(resolveTheme("system")).toBe("light");
  });

  it("restores the shared default preference on reset", () => {
    act(() => useThemeBuilderStore.getState().setAppearance("dark"));
    expect(useThemeStore.getState().theme).toBe("dark");

    act(() => useThemeBuilderStore.getState().reset());

    expect(useThemeStore.getState().theme).toBe(DEFAULT_THEME_BUILDER_CONFIG.appearance);
    expect(useThemeBuilderStore.getState().config.appearance).toBe(
      DEFAULT_THEME_BUILDER_CONFIG.appearance
    );
  });
});
