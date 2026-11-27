import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ThemeBuilder from "@/components/settings/ThemeBuilder";
import ThemePresetLibrary from "@/components/settings/ThemePresetLibrary";
import {
  DEFAULT_THEME_BUILDER_CONFIG,
  DEFAULT_THEME_LIBRARY,
  THEME_BUILDER_STORAGE_KEY,
  applyThemeBuilder,
  safeInternalHref,
  validateThemeBuilderImport,
  useThemeBuilderStore,
} from "@/store/themeBuilderStore";
import { resolveTheme, useThemeModeAuthority, useThemeStore } from "@/store/themeStore";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

function ModeAuthorityProbe() {
  const authority = useThemeModeAuthority();
  return (
    <output data-testid="mode-authority">
      {authority.preference}:{authority.resolvedMode}
    </output>
  );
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
    useThemeBuilderStore.setState({
      hydrated: false,
      autoSave: true,
      dirty: false,
      past: [],
      future: [],
      previewConfig: null,
      library: { ...DEFAULT_THEME_LIBRARY, themes: [], recentIds: [] },
    });
    useThemeBuilderStore.getState().reset();
  });
  document.documentElement.style.removeProperty("--radius-none");
});

afterEach(() => {
  cleanup();
});

describe("theme lifecycle controls", () => {
  it("exposes only lifecycle actions, no global token controls", () => {
    const { container } = render(<ThemeBuilder />);

    expect(screen.getByText("Theme lifecycle")).not.toBeNull();
    expect(screen.getByLabelText("Auto-save")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Undo" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Redo" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "common.actions.save" })).not.toBeNull();
    expect(container.querySelector("[data-global-setting]")).toBeNull();

    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText("Component token editor")).toBeNull();
    expect(screen.queryByLabelText("Button radius")).toBeNull();
    expect(screen.queryByLabelText("Card radius")).toBeNull();
    expect(screen.queryByLabelText("Input height")).toBeNull();
    expect(screen.queryByLabelText("Toast shadow")).toBeNull();
  });

  it("keeps section links internal", () => {
    expect(safeInternalHref("/orders")).toBe("/orders");
    expect(safeInternalHref("https://example.com")).toBeNull();
    expect(safeInternalHref("//example.com")).toBeNull();
    expect(safeInternalHref("javascript:alert(1)")).toBeNull();
  });
});

describe("single light/dark mode authority", () => {
  it("makes the shared store authoritative when seeded values conflict", async () => {
    act(() => useThemeStore.setState({ theme: "system" }));
    localStorage.setItem("theme", "dark");
    localStorage.setItem(
      THEME_BUILDER_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_THEME_BUILDER_CONFIG, appearance: "light" })
    );
    act(() => useThemeBuilderStore.setState({ hydrated: false }));

    await act(async () => {
      await useThemeStore.getState().hydrate();
    });
    act(() => useThemeBuilderStore.getState().hydrate());

    const authority = useThemeStore.getState().theme;
    const config = useThemeBuilderStore.getState().config;
    expect(authority).toBe("dark");
    expect(config.appearance).toBe("dark");

    render(<ModeAuthorityProbe />);
    expect(screen.getByTestId("mode-authority").textContent).toBe("dark:dark");

    applyThemeBuilder(config, resolveTheme(authority));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.dataset.builderAppearance).toBe("delegated-to-theme-store");
  });

  it("delegates builder appearance changes to the shared authority", () => {
    act(() => useThemeBuilderStore.getState().setAppearance("light"));

    expect(useThemeStore.getState().theme).toBe("light");
    expect(useThemeBuilderStore.getState().config.appearance).toBe("light");
    expect(localStorage.getItem("theme")).toBe("light");
  });

  it("follows OS theme changes while preference is system", () => {
    const listeners = new Set<() => void>();
    const media = {
      matches: false,
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addListener: vi.fn((listener: () => void) => listeners.add(listener)),
      removeListener: vi.fn((listener: () => void) => listeners.delete(listener)),
      addEventListener: vi.fn((_type: string, listener: () => void) => listeners.add(listener)),
      removeEventListener: vi.fn((_type: string, listener: () => void) => listeners.delete(listener)),
      dispatchEvent: vi.fn(() => true),
    };
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({ ...media, media: query })),
    });

    act(() => useThemeStore.setState({ theme: "system" }));
    render(<ModeAuthorityProbe />);
    expect(screen.getByTestId("mode-authority").textContent).toBe("system:light");

    act(() => {
      media.matches = true;
      listeners.forEach((listener) => listener());
    });
    expect(screen.getByTestId("mode-authority").textContent).toBe("system:dark");

    act(() => useThemeStore.getState().setTheme("light"));
    expect(screen.getByTestId("mode-authority").textContent).toBe("light:light");

    act(() => {
      media.matches = false;
      listeners.forEach((listener) => listener());
    });
    expect(screen.getByTestId("mode-authority").textContent).toBe("light:light");
  });
});

describe("versioned preset import and export", () => {
  it("round-trips a valid exported config", () => {
    act(() =>
      useThemeBuilderStore
        .getState()
        .update((current) => ({ ...current, themeName: "Round trip" }))
    );
    const exported = useThemeBuilderStore.getState().exportConfig();
    const parsed = JSON.parse(exported) as { config: { version: number; themeName: string } };
    expect(parsed.config.version).toBe(DEFAULT_THEME_BUILDER_CONFIG.version);
    expect(validateThemeBuilderImport(JSON.parse(exported))?.themeName).toBe("Round trip");

    act(() => useThemeBuilderStore.getState().reset());
    expect(useThemeBuilderStore.getState().importConfig(exported)).toBe(true);
    expect(useThemeBuilderStore.getState().config.themeName).toBe("Round trip");
  });

  it("fails closed for parseable but invalid payloads", () => {
    const valid = JSON.parse(useThemeBuilderStore.getState().exportConfig()) as {
      config: Record<string, unknown>;
    };
    const wrongVersion = {
      config: { ...valid.config, version: DEFAULT_THEME_BUILDER_CONFIG.version + 1 },
    };
    const invalidPayloads = [
      "{}",
      "[]",
      JSON.stringify({ config: {} }),
      JSON.stringify(wrongVersion),
    ];

    for (const payload of invalidPayloads) {
      const before = localStorage.getItem(THEME_BUILDER_STORAGE_KEY);
      expect(useThemeBuilderStore.getState().importConfig(payload)).toBe(false);
      expect(useThemeBuilderStore.getState().previewConfig).toBeNull();
      expect(localStorage.getItem(THEME_BUILDER_STORAGE_KEY)).toBe(before);
    }
  });

  it("shows importError and creates no preview for parseable invalid payloads", () => {
    const before = localStorage.getItem(THEME_BUILDER_STORAGE_KEY);
    const valid = JSON.parse(useThemeBuilderStore.getState().exportConfig()) as {
      config: Record<string, unknown>;
    };
    const invalidPayloads = [
      "{}",
      "[]",
      JSON.stringify({ config: {} }),
      JSON.stringify({ config: { ...valid.config, version: DEFAULT_THEME_BUILDER_CONFIG.version + 1 } }),
    ];

    render(<ThemePresetLibrary />);
    fireEvent.click(screen.getByRole("button", { name: "Import theme" }));
    const dialog = screen.getAllByRole("dialog")[0];
    const textarea = dialog.querySelector("textarea") as HTMLTextAreaElement;

    for (const payload of invalidPayloads) {
      fireEvent.change(textarea, { target: { value: payload } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Import theme" }));

      expect(screen.getByText("That file is not a valid theme.")).not.toBeNull();
      expect(useThemeBuilderStore.getState().previewConfig).toBeNull();
      expect(localStorage.getItem(THEME_BUILDER_STORAGE_KEY)).toBe(before);
    }
  });

  it("previews a valid import before applying it", () => {
    act(() =>
      useThemeBuilderStore
        .getState()
        .update((current) => ({ ...current, themeName: "Imported preview" }))
    );
    const exported = useThemeBuilderStore.getState().exportConfig();
    act(() => useThemeBuilderStore.getState().reset());

    render(<ThemePresetLibrary />);
    fireEvent.click(screen.getByRole("button", { name: "Import theme" }));
    const dialog = screen.getAllByRole("dialog")[0];
    const textarea = dialog.querySelector("textarea") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: exported } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Import theme" }));

    expect(useThemeBuilderStore.getState().previewConfig?.themeName).toBe("Imported preview");
    expect(useThemeBuilderStore.getState().config.themeName).toBe(
      DEFAULT_THEME_BUILDER_CONFIG.themeName
    );

    fireEvent.click(screen.getByRole("button", { name: "Apply preview" }));
    expect(useThemeBuilderStore.getState().config.themeName).toBe("Imported preview");
    expect(useThemeBuilderStore.getState().previewConfig).toBeNull();
  });
});

describe("emitted token hygiene", () => {
  it("aliases legacy state text tokens and does not emit dead radius tokens", () => {
    const config = {
      ...DEFAULT_THEME_BUILDER_CONFIG,
      designTokens: { ...DEFAULT_THEME_BUILDER_CONFIG.designTokens, radiusScale: "lg" as const },
    };

    applyThemeBuilder(config, "light");

    const style = document.documentElement.style;
    expect(style.getPropertyValue("--theme-button-success-text")).toBe(
      "var(--toast-success-text)"
    );
    expect(style.getPropertyValue("--theme-button-warning-text")).toBe(
      "var(--toast-warning-text)"
    );
    expect(style.getPropertyValue("--radius-none")).toBe("");
    expect(style.getPropertyValue("--radius-sm")).toBe("8px");
  });
});
