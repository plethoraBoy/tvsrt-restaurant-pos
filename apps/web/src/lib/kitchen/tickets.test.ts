import { describe, expect, it } from "vitest";
import {
  CRITICAL_AFTER_MINUTES,
  DELAYED_AFTER_MINUTES,
  filterTicketsByStation,
  getElapsedMinutes,
  getStationKey,
  getStatusKey,
  getTicketPriority,
  isActiveTicket,
  isCriticallyDelayedTicket,
  isDelayedTicket,
  isPriorityTicket,
  parseKitchenTickets,
  sortTicketsForKitchen,
} from "./tickets";
import type { KitchenTicket } from "./types";

const START = Date.parse("2026-01-01T00:00:00.000Z");

function makeTicket(overrides: Partial<KitchenTicket> = {}): KitchenTicket {
  return {
    id: "ticket-1",
    orderId: "order-1",
    station: "MAIN",
    status: "NEW",
    priority: 0,
    createdAt: new Date(START).toISOString(),
    ...overrides,
  };
}

describe("getElapsedMinutes", () => {
  it("floors whole minutes and clamps negative durations", () => {
    expect(getElapsedMinutes(START + 59_000, START)).toBe(0);
    expect(getElapsedMinutes(START + 60_000, START)).toBe(1);
    expect(getElapsedMinutes(START + 119_000, START)).toBe(1);
    expect(getElapsedMinutes(START - 60_000, START)).toBe(0);
  });

  it("returns zero for invalid timestamps", () => {
    expect(getElapsedMinutes(START, "not-a-date")).toBe(0);
    expect(getElapsedMinutes(Number.NaN, START)).toBe(0);
  });

  it("accepts Date objects", () => {
    expect(getElapsedMinutes(new Date(START + 600_000), new Date(START))).toBe(10);
  });
});

describe("priority and status helpers", () => {
  it("uses the higher of ticket and order priority", () => {
    expect(getTicketPriority(makeTicket({ priority: 2, order: { id: "order-1", priority: 1 } }))).toBe(2);
    expect(getTicketPriority(makeTicket({ priority: 0, order: { id: "order-1", priority: 3 } }))).toBe(3);
    expect(isPriorityTicket(makeTicket({ priority: 1 }))).toBe(true);
    expect(isPriorityTicket(makeTicket({ priority: 0 }))).toBe(false);
  });

  it("normalizes unknown statuses without changing the stored status", () => {
    expect(getStatusKey(makeTicket({ status: "Preparing" }))).toBe("preparing");
    expect(getStatusKey(makeTicket({ status: "SURPRISE" }))).toBe("new");
  });

  it("treats only open statuses as active", () => {
    expect(isActiveTicket(makeTicket({ status: "PREPARING" }))).toBe(true);
    expect(isActiveTicket(makeTicket({ status: "READY" }))).toBe(false);
    expect(isActiveTicket(makeTicket({ status: "COMPLETED" }))).toBe(false);
  });
});

describe("delay helpers", () => {
  it("flags active tickets at the delay threshold", () => {
    const now = START + DELAYED_AFTER_MINUTES * 60_000;
    expect(isDelayedTicket(makeTicket(), now)).toBe(true);
    expect(
      isDelayedTicket(makeTicket(), START + (DELAYED_AFTER_MINUTES - 1) * 60_000),
    ).toBe(false);
  });

  it("does not flag ready or completed tickets", () => {
    const now = START + CRITICAL_AFTER_MINUTES * 60_000;
    expect(isDelayedTicket(makeTicket({ status: "READY" }), now)).toBe(false);
    expect(isCriticallyDelayedTicket(makeTicket({ status: "COMPLETED" }), now)).toBe(false);
  });

  it("uses the critical threshold for severe delays", () => {
    const now = START + CRITICAL_AFTER_MINUTES * 60_000;
    expect(isCriticallyDelayedTicket(makeTicket(), now)).toBe(true);
  });
});

describe("station filtering", () => {
  it("returns all tickets for the empty selection", () => {
    const tickets = [makeTicket(), makeTicket({ id: "ticket-2", station: "GRILL" })];
    expect(filterTicketsByStation(tickets, "")).toHaveLength(2);
  });

  it("matches stations case-insensitively and falls back to MAIN", () => {
    expect(filterTicketsByStation([makeTicket({ station: "grill" })], "GRILL")).toHaveLength(1);
    expect(filterTicketsByStation([makeTicket({ station: null as unknown as string })], "MAIN")).toHaveLength(1);
    expect(getStationKey("BEVERAGES")).toBe("beverages");
    expect(getStationKey("COLD")).toBe("main");
  });
});

describe("sortTicketsForKitchen", () => {
  it("sorts by priority, then delay, then oldest first", () => {
    const readyOld = makeTicket({
      id: "ready-old",
      status: "READY",
      createdAt: new Date(START).toISOString(),
    });
    const delayed = makeTicket({
      id: "delayed",
      createdAt: new Date(START + 20 * 60_000).toISOString(),
    });
    const priority = makeTicket({
      id: "priority",
      createdAt: new Date(START + 35 * 60_000).toISOString(),
      priority: 2,
    });
    const now = START + 40 * 60_000;

    expect(
      sortTicketsForKitchen([priority, readyOld, delayed], now).map((ticket) => ticket.id),
    ).toEqual(["priority", "delayed", "ready-old"]);
  });
});

describe("parseKitchenTickets", () => {
  it("accepts valid ticket payloads and drops malformed entries", () => {
    const parsed = parseKitchenTickets([
      {
        id: "ticket-1",
        orderId: "order-1",
        station: "grill",
        status: "preparing",
        priority: 2,
        createdAt: new Date(START).toISOString(),
        order: {
          id: "order-1",
          orderNumber: "ORD-1",
          table: { number: 7 },
          items: [{ id: "item-1", quantity: 2, menuItem: { name: "Dosa" } }],
        },
      },
      { id: "incomplete" },
      null,
    ]);

    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.order?.orderNumber).toBe("ORD-1");
    expect(parsed[0]?.order?.table?.number).toBe(7);
    expect(parsed[0]?.order?.items?.[0]?.menuItem?.name).toBe("Dosa");
  });

  it("returns an empty list for non-array input", () => {
    expect(parseKitchenTickets({ tickets: [] })).toEqual([]);
  });
});
