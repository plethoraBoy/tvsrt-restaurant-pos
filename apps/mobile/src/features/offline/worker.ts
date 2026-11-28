/**
 * Source: apps/web/src/lib/syncEngine.ts and packages/business-logic/src/sync.ts.
 * Reconnect worker for queued sales.
 *
 * Orders are flushed strictly before their payments, oldest first. A retryable
 * failure stops the batch so no payment can overtake its order. The idempotency
 * key stored with each row is reused verbatim, so a retry after an ambiguous
 * network failure can never create a duplicate sale.
 */

import type { CreateOrderInput, RecordPaymentInput } from "@restaurant-pos/validation";
import { toPosApiError } from "@/lib/api/errors";
import type { CreateOrderResponse } from "@/lib/api/orders";
import { QUEUE_MAX_ATTEMPTS, retryDelayMs } from "./queue";
import type { OfflineOrderRow, OfflinePaymentRow, QueueDatabase } from "./types";

export type FlushKind = "order" | "payment";

export type FlushEvent =
  | { type: "synced"; kind: FlushKind; clientId: string }
  | { type: "retry"; kind: FlushKind; clientId: string; attempts: number; delayMs: number }
  | { type: "conflict"; kind: FlushKind; clientId: string };

export interface FlushDependencies {
  db: QueueDatabase;
  postOrder: (input: CreateOrderInput) => Promise<CreateOrderResponse>;
  postPayment: (input: RecordPaymentInput) => Promise<unknown>;
  isOnline: () => boolean;
  now?: () => number;
  onEvent?: (event: FlushEvent) => void;
}

export interface FlushResult {
  ordersSynced: number;
  paymentsSynced: number;
  /** True when a retryable failure stopped this pass. */
  blocked: boolean;
}

export function classifyFailure(error: unknown): "retry" | "terminal" {
  const failure = toPosApiError(error);
  if (
    failure.status === 409 ||
    failure.code === "VALIDATION" ||
    failure.code === "INVALID_CREDENTIALS" ||
    failure.code === "PAIRING_INVALID"
  ) {
    return "terminal";
  }
  return failure.retryable || failure.status >= 500 ? "retry" : "terminal";
}

let flushing = false;

function byCreation<T extends { createdAt: string; clientId: string }>(a: T, b: T): number {
  const byTime = a.createdAt.localeCompare(b.createdAt);
  return byTime !== 0 ? byTime : a.clientId.localeCompare(b.clientId);
}

function isDue(row: { status: string; attempts: number; nextAttemptAt: number }, now: number): boolean {
  if (row.status === "SYNCED" || row.status === "CONFLICT") return false;
  if (row.status !== "FAILED" && row.status !== "PENDING" && row.status !== "SYNCING") return false;
  return row.nextAttemptAt <= now && row.attempts < QUEUE_MAX_ATTEMPTS;
}

function nextAttempt(
  row: { attempts: number },
  nowMs: number,
): { attempts: number; nextAttemptAt: number; status: "PENDING" | "FAILED" } {
  const attempts = row.attempts + 1;
  return {
    attempts,
    nextAttemptAt: nowMs + retryDelayMs(attempts),
    status: attempts >= QUEUE_MAX_ATTEMPTS ? "FAILED" : "PENDING",
  };
}

/** Flush all due sale rows. Safe to call on every reconnect and on a timer. */
export async function flushOfflineQueue(deps: FlushDependencies): Promise<FlushResult> {
  const empty: FlushResult = { ordersSynced: 0, paymentsSynced: 0, blocked: false };
  if (flushing || !deps.isOnline()) return empty;

  flushing = true;
  try {
    await deps.db.init();
    const nowMs = deps.now?.() ?? Date.now();
    const orders = (await deps.db.listOrders()).filter((row) => isDue(row, nowMs)).sort(byCreation);
    const allPayments = (await deps.db.listPayments()).sort(byCreation);
    const result: FlushResult = { ordersSynced: 0, paymentsSynced: 0, blocked: false };

    for (const order of orders) {
      let serverId: string | null = order.serverId;
      try {
        const response = await deps.postOrder(JSON.parse(order.payload) as CreateOrderInput);
        serverId = typeof response?.id === "string" && response.id.trim() ? response.id.trim() : serverId;
        await deps.db.updateOrder(order.clientId, {
          status: "SYNCED",
          serverId,
          attempts: 0,
          nextAttemptAt: 0,
          lastError: null,
        });
        result.ordersSynced += 1;
        deps.onEvent?.({ type: "synced", kind: "order", clientId: order.clientId });
      } catch (error) {
        await recordFailure(deps, order, error, nowMs, "order", result);
        result.blocked = true;
        break;
      }

      for (const payment of allPayments.filter((row) => row.orderClientId === order.clientId)) {
        if (!isDue(payment, nowMs) || !serverId) continue;
        const synced = await flushPayment(deps, payment, serverId, nowMs, result);
        if (!synced) {
          result.blocked = true;
          break;
        }
      }
      if (result.blocked) break;
    }

    // Payments whose order is already synced (e.g. a live order whose payment
    // failed) still need flushing even though no order work was due.
    if (!result.blocked) {
      const allOrders = await deps.db.listOrders();
      // Re-read: payments synced above already changed status in the database.
      const remainingPayments = await deps.db.listPayments();
      for (const payment of remainingPayments.sort(byCreation)) {
        if (!isDue(payment, nowMs)) continue;
        const parent = allOrders.find((row) => row.clientId === payment.orderClientId);
        if (parent && parent.status !== "SYNCED") continue;
        const serverId = parent?.serverId ?? null;
        const synced = await flushPayment(deps, payment, serverId, nowMs, result);
        if (!synced) {
          result.blocked = true;
          break;
        }
      }
    }

    return result;
  } finally {
    flushing = false;
  }
}

async function flushPayment(
  deps: FlushDependencies,
  payment: OfflinePaymentRow,
  serverId: string | null,
  nowMs: number,
  result: FlushResult,
): Promise<boolean> {
  const input = JSON.parse(payment.payload) as RecordPaymentInput;
  const resolved: RecordPaymentInput = { ...input, orderId: serverId ?? input.orderId };
  try {
    await deps.postPayment(resolved);
    await deps.db.updatePayment(payment.clientId, {
      status: "SYNCED",
      attempts: 0,
      nextAttemptAt: 0,
      lastError: null,
      payload: JSON.stringify(resolved),
    });
    result.paymentsSynced += 1;
    deps.onEvent?.({ type: "synced", kind: "payment", clientId: payment.clientId });
    return true;
  } catch (error) {
    await recordFailure(deps, payment, error, nowMs, "payment", result);
    return false;
  }
}

async function recordFailure(
  deps: FlushDependencies,
  row: OfflineOrderRow | OfflinePaymentRow,
  error: unknown,
  nowMs: number,
  kind: FlushKind,
  result: FlushResult,
): Promise<void> {
  const failure = toPosApiError(error);
  if (classifyFailure(error) === "terminal") {
    const patch = { status: "CONFLICT" as const, lastError: failure.message };
    if (kind === "order") await deps.db.updateOrder(row.clientId, patch);
    else await deps.db.updatePayment(row.clientId, patch);
    deps.onEvent?.({ type: "conflict", kind, clientId: row.clientId });
    return;
  }

  const retry = nextAttempt(row, nowMs);
  if (kind === "order") {
    await deps.db.updateOrder(row.clientId, { ...retry, lastError: failure.message });
  } else {
    await deps.db.updatePayment(row.clientId, { ...retry, lastError: failure.message });
  }
  deps.onEvent?.({ type: "retry", kind, clientId: row.clientId, attempts: retry.attempts, delayMs: retryDelayMs(retry.attempts) });
  result.blocked = true;
}
