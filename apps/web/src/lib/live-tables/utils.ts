import type { Floor, LiveTable, TableOrder } from "./types";

const MONEY = new Intl.NumberFormat("en-US");

export const money = (value: number) => MONEY.format(value);

export const seatCount = (table: LiveTable) =>
  table.seats.top + table.seats.bottom + table.seats.left + table.seats.right;

/** Floor counters derive from chair counts, never from stored totals. */
export function floorStats(floor: Floor) {
  let free = 0;
  let reserved = 0;
  let seated = 0;
  for (const table of floor.tables) {
    if (table.kind === "bar") continue;
    const seats = seatCount(table);
    if (table.status === "free") free += seats;
    else if (table.status === "reserved") reserved += seats;
    else seated += seats;
  }
  const total = free + reserved + seated;
  return {
    free,
    reserved,
    seated,
    total,
    occupancy: total ? Math.round(((reserved + seated) / total) * 100) : 0,
  };
}

export function orderTotals(order: TableOrder) {
  const subtotal = order.items.reduce((sum, item) => sum + item.amount, 0);
  const itemCount = order.items.reduce((sum, item) => sum + item.qty, 0);
  const discount = Math.round(subtotal * 0.1);
  const service = Math.round(subtotal * 0.05);
  return { subtotal, itemCount, discount, service, total: subtotal - discount + service };
}

export const tableTotal = (table: LiveTable) =>
  table.order ? orderTotals(table.order).total : 0;

export const elapsedMs = (openedAt: string, now: number) =>
  Math.max(0, now - new Date(openedAt).getTime());

/** "01:03" — the compact form used on table cards. */
export function formatHHMM(ms: number) {
  const minutes = Math.floor(ms / 60000);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** "1h 03m" — the long form used in the order panel. */
export function formatDuration(ms: number) {
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m` : `${minutes}m`;
}

export function formatClock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
