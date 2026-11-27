import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  VerticalTabs,
  VerticalTabsContent,
  VerticalTabsList,
  VerticalTabsTrigger,
} from "@restaurant-pos/ui";

function HorizontalRail() {
  return (
    <Tabs value="one">
      <TabsList label="Sections">
        <TabsTrigger value="one">One</TabsTrigger>
        <TabsTrigger value="two">Two</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

function VerticalRail() {
  return (
    <VerticalTabs value="one">
      <VerticalTabsList label="Sections">
        <VerticalTabsTrigger value="one">One</VerticalTabsTrigger>
        <VerticalTabsTrigger value="two">Two</VerticalTabsTrigger>
      </VerticalTabsList>
      <VerticalTabsContent value="one">First</VerticalTabsContent>
      <VerticalTabsContent value="two">Second</VerticalTabsContent>
    </VerticalTabs>
  );
}

afterEach(() => cleanup());

describe("dedicated vertical tabs component", () => {
  it("is a separate, simpler component from the horizontal Tabs capsule", () => {
    const { container: horizontal } = render(<HorizontalRail />);
    expect(horizontal.querySelector(".vertical-tabs")).toBeNull();
    expect(horizontal.querySelector(".tabs")).not.toBeNull();

    cleanup();

    const { container: vertical } = render(<VerticalRail />);
    expect(vertical.querySelector(".vertical-tabs")).not.toBeNull();
    expect(vertical.querySelector(".tabs")).toBeNull();
    expect(vertical.querySelectorAll(".vertical-tabs__indicator")).toHaveLength(2);
    expect(vertical.querySelectorAll(".vertical-tabs__node")).toHaveLength(0);
    expect(vertical.querySelectorAll(".vertical-tabs__chevron")).toHaveLength(0);
    expect(vertical.querySelector(".vertical-tabs__list")).not.toBeNull();
  });

  it("keeps vertical labels, selection and keyboard semantics intact", () => {
    render(<VerticalRail />);
    const list = screen.getByRole("tablist");
    expect(list).toHaveAttribute("aria-orientation", "vertical");
    expect(screen.getByRole("tab", { name: "One" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "One" })).toHaveAttribute("data-selected", "true");
    expect(screen.getByRole("tab", { name: "Two" })).not.toHaveAttribute("data-selected");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("First");
  });
});
