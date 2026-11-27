import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PosStepper from "@/components/pos/PosStepper";
import {
  PosTouchLayoutFrame,
  TouchLayoutToggle,
} from "@/components/pos/PosTouchLayout";
import {
  POS_LAYOUT_STORAGE_KEY,
  usePosLayoutStore,
} from "@/lib/pos/layoutStore";

const i18n = vi.hoisted(() => ({
  translate: (key: string, values?: Record<string, string | number>) => {
    const defaultValue = values?.defaultValue;
    let text = typeof defaultValue === "string" ? defaultValue : key;
    if (!values) return text;
    for (const [name, value] of Object.entries(values)) {
      if (name === "defaultValue") continue;
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  },
}));

vi.mock("next-intl", () => ({
  useTranslations: () => i18n.translate,
  useLocale: () => "en",
}));

beforeEach(() => {
  localStorage.clear();
  act(() => usePosLayoutStore.setState({ mode: "standard" }));
});

afterEach(() => {
  cleanup();
});

describe("touch-friendly POS layout", () => {
  it("switches with the keyboard, persists the mode and enlarges controls", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <PosTouchLayoutFrame>
        <TouchLayoutToggle />
        <PosStepper value={1} onChange={onChange} largeControls />
      </PosTouchLayoutFrame>,
    );

    const frame = container.querySelector("[data-pos-layout]");
    expect(frame).toHaveAttribute("data-pos-layout", "standard");

    const toggle = screen.getByRole("button", { name: "Touch layout" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.tab();
    expect(toggle).toHaveFocus();
    await user.keyboard("{Enter}");

    const activeToggle = await screen.findByRole("button", { name: "Standard layout" });
    expect(activeToggle).toHaveAttribute("aria-pressed", "true");
    expect(activeToggle).toHaveClass("min-h-14");
    expect(frame).toHaveAttribute("data-pos-layout", "touch");
    expect(localStorage.getItem(POS_LAYOUT_STORAGE_KEY)).toBe("touch");

    const increase = screen.getByRole("button", { name: "Increase quantity" });
    expect(increase).toHaveClass("size-12");
    fireEvent.click(increase);
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("restores a persisted mode on hydration", async () => {
    act(() => usePosLayoutStore.setState({ mode: "standard" }));
    localStorage.setItem(POS_LAYOUT_STORAGE_KEY, "touch");

    await act(async () => {
      await usePosLayoutStore.getState().hydrate();
    });

    expect(usePosLayoutStore.getState().mode).toBe("touch");
  });
});
