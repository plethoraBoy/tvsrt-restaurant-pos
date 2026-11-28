/**
 * Source: apps/web/src/lib/pos/checkout.ts and packages/pos-core/src/order.ts.
 * Order helpers for the new checkout flow.
 *
 * The mapping is deliberately pure (integer minor units, shared validation
 * shape) so it can be unit tested without a native module. The POST itself
 * lazily imports the paired API client, which keeps the mapper safe to import
 * from plain Node tests.
 */

import { createUuid } from "@restaurant-pos/business-logic";
import { API_ROUTES } from "@restaurant-pos/configuration";
import type { PosCartLine } from "@restaurant-pos/pos-core";
import type { OrderType } from "@restaurant-pos/types";
import { createOrderSchema, type CreateOrderInput } from "@restaurant-pos/validation";

export interface CheckoutOrderIdentity {
  /** Client-generated UUID; reused as the in-body and header idempotency key. */
  clientId: string;
  idempotencyKey: string;
}

/** Generate one UUID and use it for both the clientId and idempotencyKey. */
export function createOrderIdentity(idFactory: () => string = createUuid): CheckoutOrderIdentity {
  const clientId = idFactory();
  return { clientId, idempotencyKey: clientId };
}

export interface BuildCheckoutOrderInput {
  lines: readonly PosCartLine[];
  identity: CheckoutOrderIdentity;
  branchId: string;
  orderType: OrderType;
  lineDiscounts?: Readonly<Record<string, number>>;
  billDiscountMinor?: number;
  serviceChargeMinor?: number;
  deliveryChargeMinor?: number;
  tableId?: string;
  /** "walk-in" is a UI placeholder and is never sent as a customer relation. */
  customerId?: string | null;
  notes?: string;
}

function clampMinor(value: number, max: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.round(value), Math.max(0, Math.round(max)));
}

/** Map the persisted cart (minor units only) to the shared createOrderSchema. */
export function buildCreateOrderInput(input: BuildCheckoutOrderInput): CreateOrderInput {
  const items = input.lines.map((line) => {
    const grossMinor = (line.unitPriceMinor + line.addonTotalMinor) * line.quantity;
    const requestedDiscount = line.discountMinor ?? input.lineDiscounts?.[line.key] ?? 0;
    return {
      menuItemId: line.menuItemId,
      ...(line.variantId ? { variantId: line.variantId } : {}),
      addonIds: [...line.addonIds],
      quantity: Math.max(1, Math.round(line.quantity)),
      unitPriceMinor: Math.max(0, Math.round(line.unitPriceMinor)),
      addonTotalMinor: Math.max(0, Math.round(line.addonTotalMinor)),
      discountMinor: clampMinor(requestedDiscount, grossMinor),
      taxRule: line.taxRule,
    };
  });

  const candidate: CreateOrderInput = {
    branchId: input.branchId,
    ...(input.tableId ? { tableId: input.tableId } : {}),
    ...(input.customerId && input.customerId !== "walk-in" ? { customerId: input.customerId } : {}),
    clientId: input.identity.clientId,
    type: input.orderType,
    items,
    ...(input.billDiscountMinor ? { orderDiscountMinor: clampMinor(input.billDiscountMinor, 1_000_000_000) } : {}),
    ...(input.serviceChargeMinor ? { serviceChargeMinor: Math.max(0, Math.round(input.serviceChargeMinor)) } : {}),
    ...(input.deliveryChargeMinor ? { deliveryChargeMinor: Math.max(0, Math.round(input.deliveryChargeMinor)) } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
    idempotencyKey: input.identity.idempotencyKey,
  };

  // Fail fast on a malformed payload before it ever reaches the network/queue.
  return createOrderSchema.parse(candidate);
}

export interface CreateOrderResponse {
  id?: unknown;
  [key: string]: unknown;
}

/** Single POST /orders call site for both live checkout and queue replay. */
export async function postCreateOrder(input: CreateOrderInput): Promise<CreateOrderResponse> {
  const { posApi, posRequest } = await import("./client");
  const body = createOrderSchema.parse(input);
  return posRequest(() =>
    posApi.post<CreateOrderResponse>(API_ROUTES.orders, body, {
      headers: { "Idempotency-Key": body.idempotencyKey },
    }),
  );
}

/** The backend echoes the created order; the clientId is our local fallback. */
export function orderIdFromResponse(response: CreateOrderResponse | null | undefined): string | null {
  const id = response?.id;
  return typeof id === "string" && id.trim() ? id.trim() : null;
}

/* -------------------------------------------------------------------------- */
/* Order history + refunds (new Orders screen)                                */
/* -------------------------------------------------------------------------- */

/** GET /orders accepts the same filters the legacy list screen used. */
export interface OrderHistoryFilters {
  status?: string | null;
  search?: string | null;
  signal?: AbortSignal;
}

export interface PosOrderRow {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  totalMinor: number;
  paidMinor: number;
  refundedMinor: number;
  /** Paid minus already-refunded, clamped to zero. */
  maxRefundMinor: number;
  tableNumber: string | null;
  customerName: string | null;
  itemCount: number;
  items: { name: string; quantity: number; totalMinor: number }[];
  payments: { method: string; amountMinor: number; reference: string | null }[];
}

export interface OrderHistoryClient {
  get<T>(path: string, options?: { signal?: AbortSignal }): Promise<T>;
}

export const ORDERS_STALE_TIME = 15_000;

export const ordersKeys = {
  all: ["pos", "orders"] as const,
  list: (filters: Pick<OrderHistoryFilters, "status" | "search">) =>
    [...ordersKeys.all, "list", filters.status ?? "all", filters.search?.trim() ?? ""] as const,
} as const;

type RawRecord = Record<string, unknown>;

function asRecord(value: unknown): RawRecord {
  return typeof value === "object" && value !== null ? (value as RawRecord) : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function rowsFrom(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  for (const key of ["items", "data", "orders"] as const) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

/** Convert an API decimal amount (e.g. "125.50") into integer minor units. */
export function decimalToMinor(value: unknown): number {
  const numeric = typeof value === "string" ? Number(value.trim()) : typeof value === "number" ? value : 0;
  return Number.isFinite(numeric) ? Math.round(numeric * 100) : 0;
}

/** Convert integer minor units back to the decimal string the backend expects. */
export function minorToDecimalString(minor: number): string {
  const safe = Math.max(0, Math.round(minor));
  return `${Math.floor(safe / 100)}.${String(safe % 100).padStart(2, "0")}`;
}

function minorFrom(record: RawRecord, minorKey: string, majorKey: string): number {
  if (record[minorKey] !== undefined) {
    const value = Number(record[minorKey]);
    return Number.isFinite(value) ? Math.round(value) : 0;
  }
  return decimalToMinor(record[majorKey]);
}

/** Map one loose /orders record into the minor-unit view model. */
export function normalizeOrder(raw: unknown): PosOrderRow | null {
  const record = asRecord(raw);
  const id = asString(record.id);
  if (!id) return null;

  const payments = (Array.isArray(record.payments) ? record.payments : [])
    .map(asRecord)
    .map((payment) => ({
      method: asString(payment.method).toUpperCase() || "UNKNOWN",
      amountMinor: Math.max(0, minorFrom(payment, "amountMinor", "amount")),
      reference: asString(payment.reference) || null,
      refundedMinor: Math.max(
        0,
        minorFrom(payment, "refundedMinor", "refundedAmount") || minorFrom(payment, "refundedMinor", "refunded"),
      ),
    }));
  const refundRows = Array.isArray(record.refunds) ? record.refunds.map(asRecord) : [];
  const paidMinor = payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  const refundedMinor =
    payments.reduce((sum, payment) => sum + payment.refundedMinor, 0) +
    refundRows.reduce((sum, refund) => sum + Math.max(0, minorFrom(refund, "amountMinor", "amount")), 0);
  const items = (Array.isArray(record.items) ? record.items : []).map(asRecord).map((item) => ({
    name: asString(item.name) || asString(item.menuItemName) || "Item",
    quantity: Math.max(0, Math.round(Number(item.quantity ?? 0) || 0)),
    totalMinor: Math.max(0, minorFrom(item, "totalMinor", "total")),
  }));
  const table = asRecord(record.table);

  return {
    id,
    orderNumber: asString(record.orderNumber) || id.slice(-8).toUpperCase(),
    status: asString(record.status).toUpperCase() || "PENDING",
    createdAt: asString(record.createdAt),
    totalMinor: Math.max(0, minorFrom(record, "totalMinor", "total")),
    paidMinor,
    refundedMinor,
    maxRefundMinor: Math.max(0, paidMinor - refundedMinor),
    tableNumber: asString(table.number) || asString(record.tableNumber) || null,
    customerName: asString(asRecord(record.customer).name) || null,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    items,
    payments: payments.map(({ method, amountMinor, reference }) => ({ method, amountMinor, reference })),
  };
}

export function buildOrdersPath(filters: Pick<OrderHistoryFilters, "status" | "search"> = {}): string {
  const params = new URLSearchParams();
  const status = filters.status?.trim();
  const search = filters.search?.trim();
  if (status && status !== "ALL") params.set("status", status);
  if (search) params.set("search", search);
  const query = params.toString();
  return query ? `${API_ROUTES.orders}?${query}` : API_ROUTES.orders;
}

export async function fetchOrders(client: OrderHistoryClient, filters: OrderHistoryFilters = {}): Promise<PosOrderRow[]> {
  const payload = await client.get<unknown>(buildOrdersPath(filters), { signal: filters.signal });
  return rowsFrom(payload).map(normalizeOrder).filter((order): order is PosOrderRow => order !== null);
}

/** Local search keeps the list responsive while the server filter is in flight. */
export function filterOrders(orders: readonly PosOrderRow[], filters: { status?: string | null; search?: string | null }): PosOrderRow[] {
  const needle = filters.search?.trim().toLowerCase() ?? "";
  const status = filters.status?.trim().toUpperCase();
  return orders.filter((order) => {
    if (status && status !== "ALL" && order.status !== status) return false;
    if (!needle) return true;
    return `${order.orderNumber} ${order.customerName ?? ""} ${order.tableNumber ?? ""}`
      .toLowerCase()
      .includes(needle);
  });
}

/** A fresh UUID per logical refund; retries must reuse the same key. */
export function createRefundIdempotencyKey(idFactory: () => string = createUuid): string {
  return idFactory();
}

export interface RefundRequest {
  orderId: string;
  amountMinor: number;
  reason: string;
  idempotencyKey: string;
}

export interface RefundRequestPayload {
  body: { orderId: string; amount: string; reason: string };
  headers: { "Idempotency-Key": string };
}

/** Build the POST /payments/refund body + idempotency header from minor units. */
export function buildRefundRequest(input: RefundRequest): RefundRequestPayload {
  const orderId = input.orderId.trim();
  const reason = input.reason.trim();
  const amount = Math.round(input.amountMinor);
  const key = input.idempotencyKey.trim();
  if (!orderId) throw new Error("Choose an order to refund.");
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a refund amount greater than zero.");
  if (!reason) throw new Error("Enter a reason for the refund.");
  if (!key) throw new Error("A refund needs an idempotency key. Try again.");
  return {
    body: { orderId, amount: minorToDecimalString(amount), reason },
    headers: { "Idempotency-Key": key },
  };
}

export interface RefundResponse {
  id?: unknown;
  [key: string]: unknown;
}

/** Single POST /payments/refund call site. Requires the payments.refund grant. */
export async function postRefund(input: RefundRequest): Promise<RefundResponse> {
  const { posApi, posRequest } = await import("./client");
  const request = buildRefundRequest(input);
  return posRequest(() =>
    posApi.post<RefundResponse>(`${API_ROUTES.payments}/refund`, request.body, { headers: request.headers }),
  );
}
