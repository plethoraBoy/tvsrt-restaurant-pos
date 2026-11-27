import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ThemeDesignerPage from "@/app/[locale]/(app)/theme-designer/page";
import ThemeBuilder from "@/components/settings/ThemeBuilder";
import ThemeDesignerStudio from "@/components/settings/ThemeDesignerStudio";
import ThemeBuilderResponsivePreview from "@/components/settings/ThemeBuilderResponsivePreview";
import { getThemePreviewVariables, useThemeBuilderStore } from "@/store/themeBuilderStore";

const toastMock = vi.fn(() => "toast-id");

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@restaurant-pos/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@restaurant-pos/ui")>();
  return {
    ...actual,
    useToast: () => ({ toast: toastMock, dismiss: vi.fn() }),
  };
});

beforeEach(() => {
  localStorage.clear();
  toastMock.mockClear();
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
  act(() => useThemeBuilderStore.getState().reset());
});

afterEach(() => {
  cleanup();
});

describe("unified theme workspace", () => {
  it("renders one lifecycle panel, the component studio and the preset library on one page", () => {
    const { container } = render(<ThemeDesignerPage />);

    expect(screen.getAllByText("Theme lifecycle")).toHaveLength(1);
    expect(container.querySelectorAll("[data-testid='theme-lifecycle']")).toHaveLength(1);
    expect(screen.getByText("Component preview studio")).not.toBeNull();
    expect(container.querySelector("[data-testid='theme-preset-library']")).not.toBeNull();
  });

  it("does not mount a second builder instance through the drawer", () => {
    const { container } = render(<ThemeDesignerPage />);

    expect(container.querySelectorAll("[data-testid='theme-lifecycle']")).toHaveLength(1);
    expect(screen.queryByLabelText("Open design controls")).toBeNull();
  });

  it("keeps component-specific and global token controls out of theme lifecycle", () => {
    const { container } = render(<ThemeBuilder />);

    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByRole("complementary", { name: "Settings" })).toBeNull();
    expect(screen.queryByLabelText("Button Radius")).toBeNull();
    expect(screen.queryByLabelText("Input Height")).toBeNull();
    expect(container.querySelector("[data-global-setting]")).toBeNull();
  });

  it("renders the three-panel studio with real shared components", () => {
    render(<ThemeDesignerStudio />);

    expect(screen.getByRole("complementary", { name: "Component explorer" })).not.toBeNull();
    expect(screen.getByRole("complementary", { name: "Settings" })).not.toBeNull();
    expect(screen.getAllByRole("button", { name: "Save order" }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Not implemented as shared components \(\d+\)/)).not.toBeNull();
  });

  it("keeps Toast in feedback and lists unavailable variants separately", () => {
    render(<ThemeDesignerStudio />);

    const actions = screen.getByRole("button", { name: /Actions/ }).parentElement as HTMLElement;
    const feedback = screen.getByRole("button", { name: /Feedback/ }).parentElement as HTMLElement;

    expect(within(feedback).getByRole("button", { name: "Toast" })).not.toBeNull();
    expect(within(actions).queryByRole("button", { name: "Toast" })).toBeNull();
    expect(screen.getByText(/Success\/warning Button variants/)).not.toBeNull();
    expect(screen.queryByText("Toast Builder")).toBeNull();
  });

  it("shows real button variants and states in both preview surfaces", () => {
    render(<ThemeDesignerStudio />);

    for (const name of ["Cancel", "Copy", "Later", "Delete", "Saving", "More actions"]) {
      expect(screen.getAllByRole("button", { name }).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("selects a component without navigating and marks it as selected", () => {
    render(<ThemeDesignerStudio />);

    const card = screen.getByRole("button", { name: "Card" });
    expect(card.getAttribute("href")).toBeNull();
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByText("Service summary")).toHaveLength(2);
  });

  it("filters the explorer without hiding the unavailable checklist", () => {
    render(<ThemeDesignerStudio />);

    fireEvent.change(screen.getByLabelText("Search components"), { target: { value: "toast" } });

    expect(screen.getByRole("button", { name: "Toast" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Card" })).toBeNull();
    expect(screen.getByText(/Not implemented as shared components \(\d+\)/)).not.toBeNull();
  });

  it("edits one component mode without changing any other component token", () => {
    const { container } = render(<ThemeDesignerStudio />);
    const beforeLight = getThemePreviewVariables(useThemeBuilderStore.getState().config, "light");
    const beforeDark = getThemePreviewVariables(useThemeBuilderStore.getState().config, "dark");

    fireEvent.change(screen.getByLabelText("Radius"), { target: { value: "18" } });

    const config = useThemeBuilderStore.getState().config;
    const afterLight = getThemePreviewVariables(config, "light");
    const afterDark = getThemePreviewVariables(config, "dark");
    expect(config.components.button?.light.radius).toBe(18);
    expect(afterLight["--button-primary-radius"]).toBe("18px");
    expect(afterDark["--button-primary-radius"]).toBe(beforeDark["--button-primary-radius"]);

    for (const key of Object.keys(beforeLight)) {
      if (key.startsWith("--button-")) continue;
      expect(afterLight[key]).toBe(beforeLight[key]);
    }

    const light = container.querySelector('[data-studio-preview="light"]') as HTMLElement;
    const dark = container.querySelector('[data-studio-preview="dark"]') as HTMLElement;
    expect(light.style.getPropertyValue("--button-primary-radius")).toBe("18px");
    expect(dark.style.getPropertyValue("--button-primary-radius")).not.toBe("18px");
  });

  it("exposes every design category and the scoped persistence action bar", () => {
    render(<ThemeDesignerStudio />);

    for (const category of [
      "General appearance",
      "Colors",
      "Typography",
      "Layout & spacing",
      "Buttons",
      "Inputs & forms",
      "Cards",
      "Tables",
      "Navigation & sidebar",
      "Dialogs & overlays",
      "Component styling",
    ]) {
      expect(screen.getAllByRole("tab", { name: category }).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("button", { name: "Save to database" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Reload" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Reset scope" })).not.toBeNull();
  });

  it("renders the responsive preview from the same theme config", () => {
    const { container } = render(<ThemeBuilderResponsivePreview />);
    const preview = container.querySelector('[data-studio-preview="responsive"]') as HTMLElement;

    expect(preview).not.toBeNull();
    expect(preview.dataset.device).toBe("desktop");
    expect(preview.style.getPropertyValue("--primary")).not.toBe("");
    expect(preview.style.getPropertyValue("--background")).not.toBe("");
  });

  it("triggers real application toasts for every feedback tone", () => {
    render(<ThemeDesignerStudio />);

    fireEvent.click(screen.getByRole("button", { name: "Toast" }));
    for (const [name, tone] of [
      ["Test Success", "success"],
      ["Test Error", "error"],
      ["Test Warning", "warning"],
      ["Test Information", "info"],
    ] as const) {
      fireEvent.click(screen.getAllByRole("button", { name })[0]);
      expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({ tone }));
    }
  });
});
