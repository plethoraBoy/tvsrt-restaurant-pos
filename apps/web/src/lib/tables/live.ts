import type { DiningTable, OrderSummary } from "./types";

export type LiveTableState = "available" | "running" | "ready" | "paid" | "reserved" | "cleaning";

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
      return "border-blue-300 bg-blue-100 text-blue-950 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-50";
    case "ready":
      return "border-green-300 bg-green-100 text-green-950 dark:border-green-700 dark:bg-green-900/40 dark:text-green-50";
    case "paid":
      return "border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-50";
    case "reserved":
      return "border-violet-300 bg-violet-100 text-violet-950 dark:border-violet-700 dark:bg-violet-900/40 dark:text-violet-50";
    case "cleaning":
      return "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
    default:
      return "border-line bg-card text-foreground";
  }
}
