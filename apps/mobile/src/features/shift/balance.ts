/**
 * Shift open/close helpers. Money is integer minor units everywhere in the UI;
 * decimal strings are produced only at the request boundary.
 */

import { API_ROUTES } from "@restaurant-pos/configuration";
import { decimalToMinor, minorToDecimalString } from "@/lib/api/orders";

export interface ShiftView {
  id: string;
  userId: string;
  branchId: string | null;
  startTime: string;
  endTime: string | null;
  openingCashMinor: number;
  closingCashMinor: number | null;
  status: string;
}

export interface ShiftClient {
  get<T>(path: string, options?: { signal?: AbortSignal }): Promise<T>;
  request<T>(path: string, options: { method: string; body?: unknown; signal?: AbortSignal }): Promise<T>;
}

export const SHIFTS_STALE_TIME = 30_000;

export const shiftKeys = {
  all: ["pos", "shifts"] as const,
  list: () => [...shiftKeys.all, "list"] as const,
} as const;

type RawRecord = Record<string, unknown>;

function asRecord(value: unknown): RawRecord {
  return typeof value === "object" && value !== null ? (value as RawRecord) : {};
}

function minorFrom(record: RawRecord, minorKey: string, majorKey: string): number {
  if (record[minorKey] !== undefined) {
    const numeric = Number(record[minorKey]);
    return Number.isFinite(numeric) ? Math.round(numeric) : 0;
  }
  return decimalToMinor(record[majorKey]);
}

function rowsFrom(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  for (const key of ["items", "data", "shifts", "rows"] as const) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

export function normalizeShift(raw: unknown): ShiftView | null {
  const record = asRecord(raw);
  const id = typeof record.id === "string" ? record.id : "";
  if (!id) return null;
  const closing =
    record.closingCash === null || record.closingCash === undefined
      ? null
      : minorFrom(record, "closingCashMinor", "closingCash");
  return {
    id,
    userId: typeof record.userId === "string" ? record.userId : "",
    branchId: typeof record.branchId === "string" ? record.branchId : null,
    startTime: typeof record.startTime === "string" ? record.startTime : "",
    endTime: typeof record.endTime === "string" ? record.endTime : null,
    openingCashMinor: Math.max(0, minorFrom(record, "openingCashMinor", "openingCash")),
    closingCashMinor: closing === null ? null : Math.max(0, closing),
    status: typeof record.status === "string" ? record.status.toUpperCase() : "OPEN",
  };
}

/** Expected cash at close = opening float + recorded cash sales. */
export function expectedTillMinor(openingCashMinor: number, cashSalesMinor: number): number {
  return Math.max(0, Math.round(openingCashMinor) + Math.round(cashSalesMinor));
}

/** Positive means surplus, negative means short. `null` until cash is counted. */
export function shiftVarianceMinor(shift: ShiftView, cashSalesMinor: number): number | null {
  if (shift.closingCashMinor === null) return null;
  return Math.round(shift.closingCashMinor) - expectedTillMinor(shift.openingCashMinor, cashSalesMinor);
}

/** POST /users/shifts payload, scoped by the backend to the signed-in user. */
export function buildOpenShiftInput(openingCashMinor: number, startTime: string = new Date().toISOString()) {
  const amount = Math.max(0, Math.round(openingCashMinor));
  return { startTime, openingCash: minorToDecimalString(amount), status: "OPEN" };
}

/** PUT /users/shifts/:id payload. */
export function buildCloseShiftInput(closingCashMinor: number, endTime: string = new Date().toISOString()) {
  const amount = Math.max(0, Math.round(closingCashMinor));
  return { endTime, closingCash: minorToDecimalString(amount), status: "CLOSED" };
}

export async function fetchShifts(client: ShiftClient, options: { signal?: AbortSignal } = {}): Promise<ShiftView[]> {
  const payload = await client.get<unknown>(`${API_ROUTES.users}/shifts`, { signal: options.signal });
  return rowsFrom(payload).map(normalizeShift).filter((shift): shift is ShiftView => shift !== null);
}

export async function postOpenShift(
  client: ShiftClient,
  openingCashMinor: number,
  startTime?: string,
): Promise<ShiftView | null> {
  const response = await client.request<unknown>(`${API_ROUTES.users}/shifts`, {
    method: "POST",
    body: buildOpenShiftInput(openingCashMinor, startTime),
  });
  return normalizeShift(response);
}

export async function putCloseShift(
  client: ShiftClient,
  shiftId: string,
  closingCashMinor: number,
  endTime?: string,
): Promise<ShiftView | null> {
  const response = await client.request<unknown>(`${API_ROUTES.users}/shifts/${encodeURIComponent(shiftId)}`, {
    method: "PUT",
    body: buildCloseShiftInput(closingCashMinor, endTime),
  });
  return normalizeShift(response);
}
