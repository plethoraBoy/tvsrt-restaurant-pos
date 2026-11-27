import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@restaurant-pos/ui";
import ThemeDesignerStudio from "@/components/settings/ThemeDesignerStudio";
import { useThemeBuilderStore } from "@/store/themeBuilderStore";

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

function SampleTabs(props: { align?: "start" | "center" | "end" }) {
  return (
    <Tabs {...props} value="one">
      <TabsList label="Sections">
        <TabsTrigger value="one">One</TabsTrigger>
        <TabsTrigger value="two">Two</TabsTrigger>
      </TabsList>
      <TabsContent value="one">First</TabsContent>
      <TabsContent value="two">Second</TabsContent>
    </Tabs>
  );
}

function rootAlign(value: string | null) {
  if (value === null) delete document.documentElement.dataset.tabsAlignment;
  else document.documentElement.dataset.tabsAlignment = value;
}

beforeEach(() => {
  localStorage.clear();
  toastMock.mockClear();
  // jsdom does not implement scrollIntoView, which the shared Select uses.
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: () => undefined,
  });
  rootAlign(null);
  delete document.documentElement.dataset.align;
  act(() => useThemeBuilderStore.getState().reset());
});

afterEach(() => {
  cleanup();
  rootAlign(null);
});

describe("production Tabs alignment from theme overrides", () => {
  it("keeps an explicit align prop even when a global override is saved", () => {
    act(() => rootAlign("end"));
    const { container } = render(<SampleTabs align="start" />);
    const tabs = container.querySelector(".tabs") as HTMLElement;

    expect(tabs.dataset.align).toBe("start");
  });

  it("applies an explicit global override to a default Tabs instance", () => {
    act(() => rootAlign("end"));
    const { container } = render(<SampleTabs />);
    const tabs = container.querySelector(".tabs") as HTMLElement;

    expect(tabs.dataset.align).toBe("end");
  });

  it("does not change the production center default for an unsaved theme", () => {
    // applyThemeBuilder always paints data-align="start" (registry default)
    // on <html>; that must NOT flip production Tabs away from center.
    act(() => {
      document.documentElement.dataset.align = "start";
      rootAlign("");
    });
    const { container } = render(<SampleTabs />);
    const tabs = container.querySelector(".tabs") as HTMLElement;

    expect(tabs.dataset.align).toBe("center");
  });

  it("follows a runtime root-override change without an explicit prop", async () => {
    const { container } = render(<SampleTabs />);
    const tabs = container.querySelector(".tabs") as HTMLElement;
    expect(tabs.dataset.align).toBe("center");

    act(() => rootAlign("start"));
    await waitFor(() => expect(tabs.dataset.align).toBe("start"));

    act(() => rootAlign("end"));
    await waitFor(() => expect(tabs.dataset.align).toBe("end"));
  });

  it("Studio preview still passes its chosen alignment into both light and dark Tabs", () => {
    const { container } = render(<ThemeDesignerStudio />);

    fireEvent.click(screen.getByRole("button", { name: "Tabs" }));
    fireEvent.click(screen.getByRole("button", { name: /Advanced/ }));
    fireEvent.click(screen.getByRole("combobox", { name: "Alignment" }));
    fireEvent.click(screen.getByRole("option", { name: "End" }));

    const light = container.querySelector('[data-studio-preview="light"] .tabs') as HTMLElement;
    const dark = container.querySelector('[data-studio-preview="dark"] .tabs') as HTMLElement;

    expect(light).not.toBeNull();
    expect(dark).not.toBeNull();
    expect(light.dataset.align).toBe("end");
    // Alignment was saved for the light edit mode only; dark has no override,
    // so the preview falls back to the global/center default.
    expect(dark.dataset.align).toBe("center");
  });
});
