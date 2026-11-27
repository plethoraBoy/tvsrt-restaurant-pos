import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ThemeBuilder from "@/components/settings/ThemeBuilder";
import ThemePresetLibrary from "@/components/settings/ThemePresetLibrary";
import {
  DEFAULT_THEME_BUILDER_CONFIG,
  DEFAULT_THEME_LIBRARY,
  THEME_BUILDER_STORAGE_KEY,
  THEME_BUILDER_LIBRARY_STORAGE_KEY,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";
import { useThemeStore } from "@/store/themeStore";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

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
    useThemeBuilderStore.setState({
      hydrated: false,
      autoSave: true,
      dirty: false,
      previewConfig: null,
      previewLibrary: null,
      library: { ...DEFAULT_THEME_LIBRARY, themes: [], recentIds: [] },
    });
    useThemeBuilderStore.getState().reset();
  });
});

afterEach(() => cleanup());

describe("theme persistence and destructive actions", () => {
  it("restores the active workspace and library after a remount/refresh simulation", () => {
    act(() => {
      useThemeBuilderStore.getState().update((current) => ({
        ...current,
        themeName: "Persisted studio theme",
        density: "compact",
      }));
      useThemeBuilderStore.getState().saveTheme("Persisted saved theme");
    });

    expect(localStorage.getItem(THEME_BUILDER_STORAGE_KEY)).toContain("Persisted studio theme");
    expect(localStorage.getItem(THEME_BUILDER_LIBRARY_STORAGE_KEY)).toContain("Persisted saved theme");

    act(() => {
      useThemeBuilderStore.setState({
        hydrated: false,
        config: JSON.parse(JSON.stringify(DEFAULT_THEME_BUILDER_CONFIG)),
      });
      useThemeBuilderStore.getState().hydrate();
    });

    const state = useThemeBuilderStore.getState();
    expect(state.config.themeName).toBe("Persisted studio theme");
    expect(state.config.density).toBe("compact");
    expect(state.library.themes[0]?.name).toBe("Persisted saved theme");

    // Setting `hydrated` back to false models a fresh component tree after a
    // browser refresh; hydrate must read the same browser storage again.
    act(() => useThemeBuilderStore.setState({ hydrated: false }));
    render(<ThemeBuilder />);
    // Theme name is owned by the Designer studio; the Builder lifecycle panel
    // only surfaces the persisted active-theme badge.
    expect(
      within(screen.getByTestId("theme-lifecycle")).getByText("Persisted studio theme"),
    ).not.toBeNull();
  });

  it("requires confirmation before resetting all customizations", () => {
    act(() => {
      useThemeBuilderStore.getState().saveTheme("Keep me");
      useThemeBuilderStore.getState().update((current) => ({ ...current, themeName: "Throw away" }));
      useThemeStore.getState().setTheme("dark");
    });

    render(<ThemePresetLibrary />);
    fireEvent.click(screen.getByRole("button", { name: "Reset all" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Reset all customizations?")).not.toBeNull();
    expect(useThemeBuilderStore.getState().config.themeName).toBe("Throw away");

    fireEvent.click(within(dialog).getByRole("button", { name: "common.actions.cancel" }));
    expect(useThemeBuilderStore.getState().config.themeName).toBe("Throw away");

    fireEvent.click(screen.getByRole("button", { name: "Reset all" }));
    const confirmDialog = screen.getByRole("dialog");
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "Reset all" }));

    const state = useThemeBuilderStore.getState();
    expect(state.config.themeName).toBe(DEFAULT_THEME_BUILDER_CONFIG.themeName);
    expect(useThemeStore.getState().theme).toBe(DEFAULT_THEME_BUILDER_CONFIG.appearance);
    expect(state.library.themes.some((theme) => theme.name === "Keep me")).toBe(true);
  });
});
