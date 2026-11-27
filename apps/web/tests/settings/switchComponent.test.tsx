import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Switch } from "@restaurant-pos/ui";

afterEach(() => cleanup());

describe("Switch component", () => {
  it("uses a scalable track and thumb with explicit state", () => {
    const onCheckedChange = vi.fn();
    const { container } = render(
      <Switch checked={false} label="Kitchen alerts" onCheckedChange={onCheckedChange} />,
    );

    const control = screen.getByRole("switch", { name: "Kitchen alerts" });
    expect(control).toHaveAttribute("aria-checked", "false");
    expect(control).toHaveAttribute("data-state", "unchecked");
    expect(control).toHaveClass("ui-switch");
    expect(container.querySelector(".ui-switch__thumb")).not.toBeNull();
    expect(container.querySelectorAll(".ui-switch__thumb")).toHaveLength(1);

    fireEvent.click(control);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });
});
