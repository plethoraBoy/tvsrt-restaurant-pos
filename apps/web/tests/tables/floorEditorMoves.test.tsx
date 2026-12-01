import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import FloorEditor from "@/components/tables/FloorEditor";
import type { DiningTable, Floor } from "@/lib/tables/types";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@/components/common/ConfirmationDialog", () => ({
  ConfirmationDialog: ({ open }: { open: boolean }) =>
    open ? <div role="dialog">confirmation</div> : null,
}));

const table: DiningTable = {
  id: "table-1",
  floorId: "floor-1",
  number: "12",
  capacity: 4,
  status: "AVAILABLE",
  posX: 2,
  posY: 2,
  shape: "square",
};

const floor: Floor = {
  id: "floor-1",
  branchId: "branch-1",
  name: "Ground floor",
  sortOrder: 0,
  tables: [table],
};

function renderEditor(busy = false) {
  const onMove = vi.fn();
  const onToggleSelect = vi.fn();
  const onStatusChange = vi.fn();
  const onDelete = vi.fn();
  render(
    <FloorEditor
      floor={floor}
      groups={[]}
      orders={[]}
      selectedIds={[]}
      busy={busy}
      onToggleSelect={onToggleSelect}
      onMove={onMove}
      onStatusChange={onStatusChange}
      onDelete={onDelete}
    />,
  );
  return { onMove, onDelete };
}

describe("FloorEditor move controls", () => {
  afterEach(cleanup);

  it("exposes visible move controls wired to the merged position helper", () => {
    const { onMove } = renderEditor();

    fireEvent.click(screen.getByTestId("table-move-up-table-1"));
    expect(onMove).toHaveBeenLastCalledWith("table-1", { posX: 2, posY: 1 });

    fireEvent.click(screen.getByTestId("table-move-left-table-1"));
    expect(onMove).toHaveBeenLastCalledWith("table-1", { posX: 1, posY: 2 });

    fireEvent.click(screen.getByTestId("table-move-right-table-1"));
    expect(onMove).toHaveBeenLastCalledWith("table-1", { posX: 3, posY: 2 });

    fireEvent.click(screen.getByTestId("table-move-down-table-1"));
    expect(onMove).toHaveBeenLastCalledWith("table-1", { posX: 2, posY: 3 });
  });

  it("supports arrow-key movement on a focused table", () => {
    const { onMove } = renderEditor();
    const cell = screen.getByRole("gridcell");

    fireEvent.keyDown(cell, { key: "ArrowRight" });
    expect(onMove).toHaveBeenCalledWith("table-1", { posX: 3, posY: 2 });

    fireEvent.keyDown(cell, { key: "ArrowDown" });
    expect(onMove).toHaveBeenLastCalledWith("table-1", { posX: 2, posY: 3 });
  });

  it("respects a busy floor and never moves tables while saving", () => {
    const { onMove } = renderEditor(true);

    for (const direction of ["up", "left", "right", "down"] as const) {
      expect(screen.getByTestId(`table-move-${direction}-table-1`)).toBeDisabled();
    }
    fireEvent.keyDown(screen.getByRole("gridcell"), { key: "ArrowLeft" });
    expect(onMove).not.toHaveBeenCalled();
  });
});
