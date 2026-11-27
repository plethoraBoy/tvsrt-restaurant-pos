/**
 * Pure helpers shared by the Phase 1 business screens.
 * Keeping payload building and validation here makes the page components thin
 * and gives the tests a stable surface to exercise.
 */

export type ValidationResult<T> = { ok: true; payload: T } | { ok: false };

export interface BranchFormValues {
  name: string;
  code: string;
  address: string;
  phone: string;
  restaurantId: string;
}

export interface BranchPayload {
  name: string;
  code: string;
  restaurantId: string;
  address: string | null;
  phone: string | null;
}

export interface DiscountFormValues {
  name: string;
  type: string;
  value: string;
  active: boolean;
}

export interface DiscountPayload {
  name: string;
  type: "PERCENT" | "FIXED";
  value: number;
  active: boolean;
}

export interface ReservationFormValues {
  customerName: string;
  phone: string;
  partySize: string;
  time: string;
  tableId: string;
  status: string;
  notes: string;
}

export interface ReservationPayload {
  customerName: string;
  phone: string | null;
  partySize: number;
  time: string;
  tableId: string | null;
  status: string;
  notes: string | null;
}

export interface ShiftFormValues {
  userId: string;
  branchId: string;
  startTime: string;
  endTime: string;
  openingCash: string;
  closingCash: string;
  status: string;
}

export interface ShiftPayload {
  userId: string;
  branchId: string;
  startTime: string;
  endTime: string | null;
  openingCash: number;
  closingCash: number | null;
  status: string;
}

export interface PurchaseOrderDraftItem {
  ingredientId: string;
  quantity: string;
  unitCost: string;
}

export interface PurchaseOrderFormValues {
  supplierId: string;
  branchId: string;
  status: string;
  items: PurchaseOrderDraftItem[];
}

export interface PurchaseOrderLinePayload {
  ingredientId: string;
  quantity: number;
  unitCost: number;
}

export interface PurchaseOrderPayload {
  supplierId: string;
  branchId: string;
  status: string;
  total: number;
  items: PurchaseOrderLinePayload[];
}

export interface TaxFormValues {
  name: string;
  cgst: string | number;
  sgst: string | number;
  igst: string | number;
  serviceCharge: string | number;
  active: boolean;
}

export interface TaxPayload {
  name: string;
  cgst: number;
  sgst: number;
  igst: number;
  serviceCharge: number;
  active: boolean;
}

export interface RefundFormValues {
  orderId: string;
  amount: string;
  reason: string;
}

export interface RefundPayload {
  orderId: string;
  amount: number;
  reason: string;
}

function trim(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function optional(value: string | null | undefined): string | null {
  const result = trim(value);
  return result || null;
}

/** Parse a numeric form value. Blank input becomes `fallback`. */
export function toNumber(value: string | number | null | undefined, fallback: number | null = null): number | null {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function buildBranchPayload(values: BranchFormValues): ValidationResult<BranchPayload> {
  const name = trim(values.name);
  const code = trim(values.code);
  const restaurantId = trim(values.restaurantId);
  if (!name || !code || !restaurantId) return { ok: false };
  return {
    ok: true,
    payload: {
      name,
      code,
      restaurantId,
      address: optional(values.address),
      phone: optional(values.phone),
    },
  };
}

export function normalizeDiscountType(value: string): "PERCENT" | "FIXED" {
  return value.trim().toUpperCase() === "PERCENT" ? "PERCENT" : "FIXED";
}

export function buildDiscountPayload(values: DiscountFormValues): ValidationResult<DiscountPayload> {
  const name = trim(values.name);
  const value = toNumber(values.value);
  if (!name || value === null || value < 0) return { ok: false };
  const type = normalizeDiscountType(values.type);
  if (type === "PERCENT" && value > 100) return { ok: false };
  return { ok: true, payload: { name, type, value, active: values.active } };
}

/** Convert a stored date to the value expected by `<input type="datetime-local">`. */
export function toDateTimeLocal(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Convert a datetime-local value to an ISO string, or null when invalid. */
export function fromDateTimeLocal(value: string | null | undefined): string | null {
  const trimmed = trim(value);
  if (!trimmed) return null;
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function buildReservationPayload(values: ReservationFormValues): ValidationResult<ReservationPayload> {
  const customerName = trim(values.customerName);
  const partySize = toNumber(values.partySize);
  const time = fromDateTimeLocal(values.time);
  if (!customerName || !time || partySize === null || !Number.isInteger(partySize) || partySize <= 0) {
    return { ok: false };
  }
  return {
    ok: true,
    payload: {
      customerName,
      phone: optional(values.phone),
      partySize,
      time,
      tableId: optional(values.tableId),
      status: trim(values.status).toUpperCase() || "BOOKED",
      notes: optional(values.notes),
    },
  };
}

export function buildShiftPayload(values: ShiftFormValues): ValidationResult<ShiftPayload> {
  const userId = trim(values.userId);
  const branchId = trim(values.branchId);
  const startTime = fromDateTimeLocal(values.startTime);
  const endTime = fromDateTimeLocal(values.endTime);
  const openingCash = toNumber(values.openingCash, 0);
  const closingCash = toNumber(values.closingCash);
  if (!userId || !branchId || !startTime || openingCash === null || openingCash < 0) return { ok: false };
  if (closingCash !== null && closingCash < 0) return { ok: false };
  return {
    ok: true,
    payload: {
      userId,
      branchId,
      startTime,
      endTime,
      openingCash,
      closingCash,
      status: trim(values.status).toUpperCase() || "OPEN",
    },
  };
}

export function buildPurchaseOrderPayload(values: PurchaseOrderFormValues): ValidationResult<PurchaseOrderPayload> {
  const supplierId = trim(values.supplierId);
  const branchId = trim(values.branchId);
  const items: PurchaseOrderLinePayload[] = [];
  if (!supplierId || !branchId) return { ok: false };

  for (const item of values.items) {
    const ingredientId = trim(item.ingredientId);
    const quantity = toNumber(item.quantity);
    const unitCost = toNumber(item.unitCost, 0);
    if (!ingredientId || quantity === null || quantity <= 0 || unitCost === null || unitCost < 0) continue;
    items.push({ ingredientId, quantity, unitCost });
  }
  if (!items.length) return { ok: false };

  const total = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
  return {
    ok: true,
    payload: {
      supplierId,
      branchId,
      status: trim(values.status).toUpperCase() || "DRAFT",
      total: Math.round(total * 100) / 100,
      items,
    },
  };
}

export function buildTaxPayload(values: TaxFormValues): ValidationResult<TaxPayload> {
  const name = trim(values.name);
  const cgst = toNumber(values.cgst, 0);
  const sgst = toNumber(values.sgst, 0);
  const igst = toNumber(values.igst, 0);
  const serviceCharge = toNumber(values.serviceCharge, 0);
  if (!name || cgst === null || sgst === null || igst === null || serviceCharge === null) return { ok: false };
  if ([cgst, sgst, igst, serviceCharge].some((rate) => rate < 0 || rate > 100)) return { ok: false };
  return { ok: true, payload: { name, cgst, sgst, igst, serviceCharge, active: values.active } };
}

export function buildRefundPayload(values: RefundFormValues): ValidationResult<RefundPayload> {
  const orderId = trim(values.orderId);
  const amount = toNumber(values.amount);
  const reason = trim(values.reason);
  if (!orderId || !reason || amount === null || amount <= 0) return { ok: false };
  return { ok: true, payload: { orderId, amount, reason } };
}

export function canIssueRefund(amount: number, paid: number, alreadyRefunded: number): boolean {
  if (!Number.isFinite(amount) || amount <= 0) return false;
  return amount <= paid - alreadyRefunded;
}

export function statusTone(status: string): "success" | "warning" | "danger" | "info" | "neutral" {
  const value = status.toUpperCase();
  if (["ACTIVE", "COMPLETED", "RECEIVED", "SEATED", "SUCCESS", "OPEN"].includes(value)) return "success";
  if (["BOOKED", "PENDING", "DRAFT", "ORDERED", "NEW", "PREPARING"].includes(value)) return "warning";
  if (["CANCELLED", "CANCELED", "INACTIVE", "REFUNDED", "FAILED"].includes(value)) return "danger";
  if (["RETURNED", "APPROVED"].includes(value)) return "info";
  return "neutral";
}

/** Turn the JSON string stored in audit details into a short readable line. */
export function formatAuditDetails(details: string | null | undefined): string {
  const raw = trim(details);
  if (!raw) return "";
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return String(parsed ?? "");
    return Object.entries(parsed as Record<string, unknown>)
      .slice(0, 6)
      .map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
      .join(" · ");
  } catch {
    return raw;
  }
}

export function invoiceFileBase(invoiceNumber: string): string {
  const safe = invoiceNumber.replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/^-+|-+$/g, "");
  return safe || "invoice";
}
