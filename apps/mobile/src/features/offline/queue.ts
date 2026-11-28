/**
 * Source: apps/web/src/lib/offlineBilling.ts and packages/business-logic/src/sync.ts.
 * Pure queue policy: build rows for one offline sale, enqueue them atomically
 * and deduplicate on the client-generated id. No native imports here.
 */

import type { CreateOrderInput, RecordPaymentInput } from "@restaurant-pos/validation";
import type { OfflineSaleRows, QueueDatabase } from "./types";

export const QUEUE_MAX_ATTEMPTS = 5;
const RETRY_BASE_MS = 2_000;
const RETRY_MAX_MS = 60_000;

/** Backoff for the Nth failed attempt: 2s, 4s, 8s ... capped at one minute. */
export function retryDelayMs(attempts: number): number {
  const exponent = Math.max(0, Math.round(attempts) - 1);
  return Math.min(RETRY_BASE_MS * 2 ** exponent, RETRY_MAX_MS);
}

export interface BuildOfflineSaleInput {
  order: CreateOrderInput;
  payment: RecordPaymentInput;
  /** ISO creation time; defaults to now. */
  createdAt?: string;
  /** Set when the order already reached the server but the payment did not. */
  serverOrderId?: string | null;
  orderStatus?: OfflineSaleRows["order"]["status"];
}

/** Both rows share the sale's clientId so replay is idempotent end to end. */
export function buildOfflineSaleRows(input: BuildOfflineSaleInput): OfflineSaleRows {
  const clientId = input.order.clientId ?? input.order.idempotencyKey;
  const createdAt = input.createdAt ?? new Date().toISOString();
  const paymentKey = input.payment.idempotencyKey;

  return {
    order: {
      id: clientId,
      clientId,
      payload: JSON.stringify(input.order),
      status: input.orderStatus ?? "PENDING",
      attempts: 0,
      createdAt,
      nextAttemptAt: 0,
      serverId: input.serverOrderId ?? null,
      lastError: null,
    },
    payment: {
      id: paymentKey,
      clientId: paymentKey,
      orderClientId: clientId,
      payload: JSON.stringify(input.payment),
      status: "PENDING",
      attempts: 0,
      createdAt,
      nextAttemptAt: 0,
      lastError: null,
    },
  };
}

/**
 * Insert the order and its payment in one transaction. A repeated clientId is
 * a no-op: no second row, no second network attempt.
 */
export async function enqueueOfflineSale(db: QueueDatabase, rows: OfflineSaleRows): Promise<boolean> {
  return db.transaction(async () => {
    if (await db.getOrder(rows.order.clientId)) return false;
    if (await db.getPayment(rows.payment.clientId)) return false;
    await db.insertOrder(rows.order);
    await db.insertPayment(rows.payment);
    return true;
  });
}
