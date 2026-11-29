import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import TableFigure from "@/components/tables/TableFigure";

describe("TableFigure", () => {
  afterEach(cleanup);

  it("shows the table number and its status chip", () => {
    render(<TableFigure number="T-15" tone="running" chip={<span>12m</span>} />);

    expect(screen.getByText("T-15")).toBeTruthy();
    expect(screen.getByText("12m")).toBeTruthy();
  });

  it("uses a danger plate for a free table and a warning plate for a ready table", () => {
    const free = render(<TableFigure number="4" tone="free" />);
    expect(screen.getByText("4").className).toContain("bg-danger");
    free.unmount();

    render(<TableFigure number="5" tone="ready" />);
    expect(screen.getByText("5").className).toContain("bg-warning");
  });
});
