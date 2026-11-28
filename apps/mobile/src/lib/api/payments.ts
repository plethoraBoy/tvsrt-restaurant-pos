/**
 * Source: apps/web/src/lib/pos/checkout.ts and packages/validation/src/index.ts.
 * Payment helpers for the new checkout flow.
 *
 * All amounts are integer minor units. The pure helpers (change, quick cash,
 * request building) stay native-free; the POST lazily imports the paired client.
 */

import { createUuid } from "@restaurant-pos/business-logic";
import { API_ROUTES } from "@restaurant-pos/configuration";
import { recordPaymentSchema, type RecordPaymentInput } from "@restaurant-pos/validation";

/** Methods exposed by the checkout keypad; the contract also supports the rest. */
export const CHECKOUT_PAYMENT_METHODS = ["CASH", "CARD", "UPI"] as const;
export type CheckoutPaymentMethod = (typeof CHECKOUT_PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<CheckoutPaymentMethod, string> = {
  CASH: "Cash",
  CARD: "Card",
  UPI: "UPI",
};

export function createPaymentIdempotencyKey(idFactory: () => string = createUuid): string {
  return idFactory();
}

/**
 * Positive means cash back, zero is exact, negative means the tender is short.
 * Callers keep this in minor units and never convert to floating rupees.
 */
export function changeDueMinor(totalMinor: number, tenderedMinor: number): number {
  return Math.round(tenderedMinor) - Math.round(totalMinor);
}

/** Quick cash chips derived from the bill; exact amount plus round-ups. */
export function quickCashAmounts(totalMinor: number): number[] {
  const total = Math.max(0, Math.round(totalMinor));
  const roundUp = (stepMinor: number) => Math.ceil(total / stepMinor) * stepMinor;
  return Array.from(new Set([total, roundUp(10_000), roundUp(50_000), roundUp(100_000)])).filter(
    (value) => value > 0,
  );
}

export interface BuildCheckoutPaymentInput {
  orderId: string;
  amountMinor: number;
  method: CheckoutPaymentMethod;
  /** One UUID per logical sale; reused across offline queue replay. */
  key: string;
  reference?: string;
}

export function buildPaymentInput(input: BuildCheckoutPaymentInput): RecordPaymentInput {
  return recordPaymentSchema.parse({
    orderId: input.orderId,
    method: input.method,
    amountMinor: Math.max(0, Math.round(input.amountMinor)),
    ...(input.reference ? { reference: input.reference } : {}),
    idempotencyKey: input.key,
  });
}

export function paymentRequestHeaders(key: string): Record<string, string> {
  return { "Idempotency-Key": key };
}

/** Single POST /payments call site for live checkout and queue replay. */
export async function postPayment(input: RecordPaymentInput): Promise<Record<string, unknown>> {
  const { posApi, posRequest } = await import("./client");
  const body = recordPaymentSchema.parse(input);
  return posRequest(() =>
    posApi.post<Record<string, unknown>>(API_ROUTES.payments, body, paymentRequestHeaders(body.idempotencyKey)),
  );
}
