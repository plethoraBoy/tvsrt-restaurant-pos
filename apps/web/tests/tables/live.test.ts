import { describe, expect, it } from "vitest";
import { liveStateForTable } from "@/lib/tables/live";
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
});
