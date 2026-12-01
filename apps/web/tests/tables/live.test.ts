import { describe, expect, it } from "vitest";
import {
  countFloorTones,
  floorToneForState,
  liveStateForTable,
} from "@/lib/tables/live";
import type { DiningTable, OrderSummary } from "@/lib/tables/types";

const table: DiningTable = {
  id: "t1",
  floorId: "f1",
  number: "1",
  capacity: 4,
  status: "AVAILABLE",
  posX: 0,
  posY: 0,
  shape: "square",
};

function order(status: string): OrderSummary {
  return {
    id: `o-${status}`,
    orderNumber: "ORD-1",
    status,
    type: "DINE_IN",
    total: 100,
    tableId: "t1",
    createdAt: "2026-11-25T00:00:00.000Z",
    itemCount: 1,
  };
}

describe("live table state", () => {
  it("is available with no orders", () => {
    expect(liveStateForTable(table, [])).toBe("available");
  });

  it("is running while an order is being prepared", () => {
    expect(liveStateForTable(table, [order("PREPARING")])).toBe("running");
  });

  it("is ready when an order is ready or served", () => {
    expect(liveStateForTable(table, [order("READY")])).toBe("ready");
    expect(liveStateForTable(table, [order("SERVED")])).toBe("ready");
  });

  it("is paid when all orders are completed", () => {
    expect(liveStateForTable(table, [order("COMPLETED"), order("COMPLETED")])).toBe("paid");
  });

  it("honours reserved and cleaning table status", () => {
    expect(liveStateForTable({ ...table, status: "RESERVED" }, [])).toBe("reserved");
    expect(liveStateForTable({ ...table, status: "CLEANING" }, [])).toBe("cleaning");
  });

  it("groups live states into the four legend families", () => {
    expect(floorToneForState("running")).toBe("occupied");
    expect(floorToneForState("ready")).toBe("ready");
    expect(floorToneForState("paid")).toBe("paid");
    expect(floorToneForState("reserved")).toBe("reserved");
    expect(floorToneForState("cleaning")).toBe("cleaning");
    expect(floorToneForState("available")).toBe("available");
  });

  it("counts reserved and cleaning tables outside occupied", () => {
    const counts = countFloorTones(
      [
        table,
        { ...table, id: "t2", status: "RESERVED" },
        { ...table, id: "t3", status: "CLEANING" },
        { ...table, id: "t4", status: "OCCUPIED" },
      ],
      (row) => (row.status === "OCCUPIED" ? "occupied" : floorToneForState(liveStateForTable(row, []))),
    );
    expect(counts).toEqual({ available: 1, occupied: 1, reserved: 1, cleaning: 1 });
  });
});
