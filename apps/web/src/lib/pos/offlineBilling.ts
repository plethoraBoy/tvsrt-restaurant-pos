import { createUuid } from "@restaurant-pos/business-logic";
import {
  enqueueEntry,
  findByIdempotencyKey,
  type PaymentMethod,
  type QueueEntry,
  type RecordPaymentBody,
} from "../queueStore";

/**
 * Offline billing writes a RECORD_PAYMENT operation into the same durable
 * outbox used by orders. The idempotency key is minted once per logical payment
 * attempt and reused by the sync engine when connectivity returns, so the
 * backend can replay the request instead of recording a second payment.
 */
export interface QueueOfflinePaymentInput {
  orderId: string;
  method?: PaymentMethod | string;
  /** Paise, matching the shared money convention. Converted to rupees for POST /payments. */
  amountMinor: number;
  reference?: string;
  /** Reuse the key of an existing logical attempt (e.g. a retried receipt). */
  idempotencyKey?: string;
  queuedAt?: number;
}

export interface QueuedOfflinePayment {
  entry: QueueEntry;
  idempotencyKey: string;
  /** Deterministic, local-only reference shown until the server receipt exists. */
  receiptReference: string;
  /** False when the key was already in the outbox (deduplicated replay). */
  isNew: boolean;
}

/** Stable per-key provisional receipt reference; safe to derive again on reload. */
export function localReceiptReference(idempotencyKey: string): string {
  const suffix = idempotencyKey.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase();
  return `LOCAL-${suffix || "PENDING"}`;
}

/** Maps a minor-unit amount to the rupee amount accepted by POST /payments. */
export function toPaymentBody(input: QueueOfflinePaymentInput): RecordPaymentBody {
  const amount = Number.isFinite(input.amountMinor) ? Math.round(input.amountMinor) / 100 : 0;
  return {
    orderId: input.orderId,
    method: input.method ?? "CASH",
    amount,
    ...(input.reference ? { reference: input.reference } : {}),
  };
}

export function queueOfflinePayment(input: QueueOfflinePaymentInput): QueuedOfflinePayment {
  const idempotencyKey = input.idempotencyKey || createUuid();
  const existed = Boolean(findByIdempotencyKey(idempotencyKey));
  const receiptReference = localReceiptReference(idempotencyKey);
  const entry = enqueueEntry({
    body: toPaymentBody(input),
    idempotencyKey,
    queuedAt: input.queuedAt,
    operation: "RECORD_PAYMENT",
    localReceiptReference: receiptReference,
  });
  return {
    entry,
    idempotencyKey: entry.idempotencyKey,
    receiptReference: entry.localReceiptReference ?? receiptReference,
    isNew: !existed,
  };
}

export default queueOfflinePayment;
