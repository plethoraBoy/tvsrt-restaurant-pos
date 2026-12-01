import type { DiningTable, NumericValue, OrderSummary } from "./types";

export type LiveTableState = "available" | "running" | "ready" | "paid" | "reserved" | "cleaning";

/** Colour families used by the floor plan and its legend. */
export type FloorTone = "available" | "occupied" | "reserved" | "cleaning" | "ready" | "paid";

export interface FloorToneCounts {
  available: number;
  occupied: number;
  reserved: number;
  cleaning: number;
}

const CLOSED_STATUSES = new Set(["COMPLETED", "CANCELLED"]);
const READY_STATUSES = new Set(["READY", "SERVED"]);

/**
 * Derive the live colour of a table from its stored status and its open orders.
 * Payments remain authoritative on the backend; this is a display hint only.
 */
export function liveStateForTable(table: DiningTable, orders: readonly OrderSummary[]): LiveTableState {
  if (table.status === "RESERVED") return "reserved";
  if (table.status === "CLEANING") return "cleaning";

  const active = orders.filter((order) => !CLOSED_STATUSES.has(order.status.toUpperCase()));
  if (active.length === 0) {
    return orders.some((order) => order.status.toUpperCase() === "COMPLETED") ? "paid" : "available";
  }
  return active.some((order) => READY_STATUSES.has(order.status.toUpperCase())) ? "ready" : "running";
}

export function liveTableStyles(state: LiveTableState): string {
  switch (state) {
    case "running":
      return "border-info/40 bg-info-bg text-info";
    case "ready":
      return "border-success/40 bg-success-bg text-success";
    case "paid":
      return "border-primary/40 bg-primary/10 text-primary";
    case "reserved":
      return "border-warning/40 bg-warning-bg text-warning";
    case "cleaning":
      return "border-line bg-secondary text-muted";
    default:
      return "border-line bg-card text-foreground";
  }
}

/** Running and ready tables both read as occupied in the four-group legend. */
export function floorToneForState(state: LiveTableState): FloorTone {
  switch (state) {
    case "running":
      return "occupied";
    case "ready":
      return "ready";
    case "paid":
      return "paid";
    case "reserved":
      return "reserved";
    case "cleaning":
      return "cleaning";
    default:
      return "available";
  }
}

export function countFloorTones(
  tables: readonly DiningTable[],
  toneFor: (table: DiningTable) => FloorTone,
): FloorToneCounts {
  const counts: FloorToneCounts = { available: 0, occupied: 0, reserved: 0, cleaning: 0 };
  for (const table of tables) {
    switch (toneFor(table)) {
      case "occupied":
      case "ready":
      case "paid":
        counts.occupied += 1;
        break;
      case "reserved":
        counts.reserved += 1;
        break;
      case "cleaning":
        counts.cleaning += 1;
        break;
      default:
        counts.available += 1;
    }
  }
  return counts;
}

export interface TableBill {
  subtotal: number;
  discount: number;
  tax: number;
  serviceCharge: number;
  total: number;
}

/** Sum the bill components of the orders still open on a table. */
export function tableBillTotals(orders: readonly OrderSummary[]): TableBill {
  const sum = (pick: (order: OrderSummary) => NumericValue | undefined) =>
    Math.round(orders.reduce((total, order) => total + Number(pick(order) || 0), 0) * 100) / 100;
  return {
    subtotal: sum((order) => order.subtotal),
    discount: sum((order) => order.discount),
    tax: sum((order) => order.tax),
    serviceCharge: sum((order) => order.serviceCharge),
    total: sum((order) => order.total),
  };
}
