/** Pure POS checkout helpers. No new API contract is introduced here. */

export const POS_PAYMENT_METHODS = ["CASH", "CARD", "UPI"] as const;
export type PosPaymentMethod = (typeof POS_PAYMENT_METHODS)[number];

export const POS_RECEIPT_FORMATS = ["58mm", "80mm", "A4"] as const;
export type PosReceiptFormat = (typeof POS_RECEIPT_FORMATS)[number];

/**
 * Display-only change for a cash tender. Tender/change are intentionally not
 * persisted: the backend payment schema has no fields for them.
 */
export function calculateChangeMinor(totalMinor: number, tenderMinor: number): number {
  if (!Number.isFinite(totalMinor) || !Number.isFinite(tenderMinor)) return 0;
  return Math.max(0, Math.round(tenderMinor) - Math.round(totalMinor));
}

/** Body accepted by the existing POST /payments endpoint (amounts in rupees). */
export interface PosPaymentRequest {
  orderId: string;
  method: PosPaymentMethod;
  amount: string;
  reference?: string;
}

export function buildPaymentRequest(
  orderId: string,
  method: PosPaymentMethod,
  amountMinor: number,
): PosPaymentRequest {
  const amount = ((Number.isFinite(amountMinor) ? amountMinor : 0) / 100).toFixed(2);
  return { orderId, method, amount };
}

/** Thermal receipts are text; A4 is the existing invoice PDF endpoint. */
export function buildReceiptRequest(
  invoiceId: string,
  format: PosReceiptFormat,
  locale: string,
): { url: string; responseType: "text" | "blob" } {
  const query = `format=${encodeURIComponent(format === "A4" ? "a4" : format)}&locale=${encodeURIComponent(locale)}`;
  return format === "A4"
    ? { url: `/invoices/${encodeURIComponent(invoiceId)}/pdf?${query}`, responseType: "blob" }
    : { url: `/invoices/${encodeURIComponent(invoiceId)}/receipt?${query}`, responseType: "text" };
}
