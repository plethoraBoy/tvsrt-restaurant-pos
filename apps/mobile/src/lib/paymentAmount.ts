/**
 * Source: apps/web/src/lib/pos/checkout.ts.
 * Pure helpers that keep mobile payment capture within the outstanding balance.
 */

type PaymentRecord = Record<string, unknown>;

const NON_PAYING_STATUSES = new Set(["REFUNDED", "VOIDED", "CANCELLED", "FAILED"]);

function toMinor(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * 100) : 0;
}

export function paidAmountMinor(payments: readonly PaymentRecord[] | null | undefined): number {
  if (!payments) return 0;
  return payments.reduce((sum, payment) => {
    const status = typeof payment.status === "string" ? payment.status.toUpperCase() : "";
    if (NON_PAYING_STATUSES.has(status)) return sum;
    const minor =
      typeof payment.amountMinor === "number" ? Math.max(0, Math.round(payment.amountMinor)) : toMinor(payment.amount);
    return sum + minor;
  }, 0);
}

export function outstandingAmountMinor(
  totalMinor: number,
  payments: readonly PaymentRecord[] | null | undefined,
): number {
  return Math.max(0, Math.round(totalMinor) - paidAmountMinor(payments));
}

export function capPaymentAmountMinor(
  requestedMinor: number,
  outstandingMinor: number,
): number {
  return Math.max(0, Math.min(Math.round(requestedMinor), Math.max(0, Math.round(outstandingMinor))));
}
