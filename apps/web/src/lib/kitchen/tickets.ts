import {
  KITCHEN_STATIONS,
  KITCHEN_TICKET_STATUSES,
  type KitchenOrderItem,
  type KitchenOrderSummary,
  type KitchenStation,
  type KitchenTicket,
  type StationSelection,
} from "./types";

export const DELAYED_AFTER_MINUTES = 15;
export const CRITICAL_AFTER_MINUTES = 25;
export const PRIORITY_THRESHOLD = 1;

const ACTIVE_STATUSES = new Set<string>(["NEW", "ACCEPTED", "PREPARING"]);
const MINUTE_IN_MS = 60_000;

function toTimestamp(value: unknown): number | null {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toFiniteNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getElapsedMinutes(
  now: number | Date,
  createdAt: string | number | Date | null | undefined,
): number {
  const nowMs = toTimestamp(now);
  const createdMs = toTimestamp(createdAt);
  if (nowMs === null || createdMs === null) return 0;
  return Math.max(0, Math.floor((nowMs - createdMs) / MINUTE_IN_MS));
}

export function getTicketStatus(ticket: KitchenTicket): string {
  const status = toNullableString(ticket.status)?.toUpperCase() ?? "NEW";
  return status || "NEW";
}

export function getStatusKey(ticket: KitchenTicket): string {
  const status = getTicketStatus(ticket);
  return (KITCHEN_TICKET_STATUSES as readonly string[]).includes(status)
    ? status.toLowerCase()
    : "new";
}

export function getTicketPriority(ticket: KitchenTicket): number {
  return Math.max(toFiniteNumber(ticket.priority), toFiniteNumber(ticket.order?.priority));
}

export function isPriorityTicket(ticket: KitchenTicket): boolean {
  return getTicketPriority(ticket) >= PRIORITY_THRESHOLD;
}

export function isActiveTicket(ticket: KitchenTicket): boolean {
  return ACTIVE_STATUSES.has(getTicketStatus(ticket));
}

export function isDelayedTicket(
  ticket: KitchenTicket,
  now: number | Date = Date.now(),
): boolean {
  return (
    isActiveTicket(ticket) &&
    getElapsedMinutes(now, ticket.createdAt) >= DELAYED_AFTER_MINUTES
  );
}

export function isCriticallyDelayedTicket(
  ticket: KitchenTicket,
  now: number | Date = Date.now(),
): boolean {
  return (
    isActiveTicket(ticket) &&
    getElapsedMinutes(now, ticket.createdAt) >= CRITICAL_AFTER_MINUTES
  );
}

export function getStationName(station: string | null | undefined): string {
  return (toNullableString(station) ?? "MAIN").toUpperCase() || "MAIN";
}

export function getStationKey(station: string | null | undefined): string {
  const name = getStationName(station);
  return (KITCHEN_STATIONS as readonly string[]).includes(name)
    ? name.toLowerCase()
    : "main";
}

export function matchesStation(
  ticket: KitchenTicket,
  station: StationSelection,
): boolean {
  return station === "" || getStationName(ticket.station) === station;
}

export function filterTicketsByStation(
  tickets: readonly KitchenTicket[],
  station: StationSelection,
): KitchenTicket[] {
  return tickets.filter((ticket) => matchesStation(ticket, station));
}

export function sortTicketsForKitchen(
  tickets: readonly KitchenTicket[],
  now: number | Date = Date.now(),
): KitchenTicket[] {
  return [...tickets].sort((left, right) => {
    const priorityDelta = getTicketPriority(right) - getTicketPriority(left);
    if (priorityDelta !== 0) return priorityDelta;

    const delayedDelta =
      Number(isDelayedTicket(right, now)) - Number(isDelayedTicket(left, now));
    if (delayedDelta !== 0) return delayedDelta;

    const leftCreated = toTimestamp(left.createdAt) ?? Number.POSITIVE_INFINITY;
    const rightCreated = toTimestamp(right.createdAt) ?? Number.POSITIVE_INFINITY;
    return leftCreated - rightCreated;
  });
}

function parseOrderItem(value: unknown): KitchenOrderItem | null {
  if (!isRecord(value)) return null;
  const id = toNullableString(value.id);
  if (!id) return null;

  const menuItemValue = value.menuItem;
  const menuItem = isRecord(menuItemValue)
    ? { name: toNullableString(menuItemValue.name) }
    : null;

  return {
    id,
    quantity: toFiniteNumber(value.quantity),
    notes: toNullableString(value.notes),
    menuItem,
  };
}

function parseOrder(value: unknown, fallbackId: string): KitchenOrderSummary | null {
  if (!isRecord(value)) return null;

  const tableValue = value.table;
  const table = isRecord(tableValue)
    ? {
        number:
          toNullableString(tableValue.number) ??
          (typeof tableValue.number === "number" ? tableValue.number : null),
      }
    : null;

  const items = Array.isArray(value.items)
    ? value.items.flatMap((item) => {
        const parsed = parseOrderItem(item);
        return parsed ? [parsed] : [];
      })
    : [];

  return {
    id: toNullableString(value.id) ?? fallbackId,
    orderNumber: toNullableString(value.orderNumber),
    table,
    items,
    priority: toFiniteNumber(value.priority),
  };
}

export function parseKitchenTickets(value: unknown): KitchenTicket[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const id = toNullableString(entry.id);
    const orderId = toNullableString(entry.orderId);
    const createdAt = toNullableString(entry.createdAt);
    if (!id || !orderId || !createdAt) return [];

    return [
      {
        id,
        orderId,
        station: toNullableString(entry.station) ?? "MAIN",
        status: toNullableString(entry.status) ?? "NEW",
        priority: toFiniteNumber(entry.priority),
        createdAt,
        startedAt: toNullableString(entry.startedAt),
        readyAt: toNullableString(entry.readyAt),
        order: parseOrder(entry.order, orderId),
      },
    ];
  });
}

export function isKitchenStation(value: string): value is KitchenStation {
  return (KITCHEN_STATIONS as readonly string[]).includes(value);
}
