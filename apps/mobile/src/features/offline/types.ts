/** Queue row shapes shared by the SQLite store and the pure flush worker. */

export type QueueStatus = "PENDING" | "SYNCING" | "SYNCED" | "FAILED" | "CONFLICT";

export interface OfflineOrderRow {
  id: string;
  /** Same UUID used as clientId, body idempotencyKey and request header. */
  clientId: string;
  payload: string;
  status: QueueStatus;
  attempts: number;
  createdAt: string;
  /** Epoch milliseconds before another attempt is allowed. */
  nextAttemptAt: number;
  /** Server order id, known after the first successful POST. */
  serverId: string | null;
  lastError: string | null;
}

export interface OfflinePaymentRow {
  id: string;
  /** Payment idempotency key (one per logical sale). */
  clientId: string;
  /** Links the payment to the queued order's clientId. */
  orderClientId: string;
  payload: string;
  status: QueueStatus;
  attempts: number;
  createdAt: string;
  nextAttemptAt: number;
  lastError: string | null;
}

export interface OfflineOrderPatch {
  status?: QueueStatus;
  attempts?: number;
  nextAttemptAt?: number;
  serverId?: string | null;
  lastError?: string | null;
  payload?: string;
}

export interface OfflinePaymentPatch {
  status?: QueueStatus;
  attempts?: number;
  nextAttemptAt?: number;
  lastError?: string | null;
  payload?: string;
}

export interface OfflineSaleRows {
  order: OfflineOrderRow;
  payment: OfflinePaymentRow;
}

/**
 * Minimal persistence contract. The real implementation uses expo-sqlite;
 * tests provide an in-memory implementation of the same interface.
 */
export interface QueueDatabase {
  init(): Promise<void>;
  transaction<T>(task: () => Promise<T>): Promise<T>;
  getOrder(clientId: string): Promise<OfflineOrderRow | null>;
  getPayment(clientId: string): Promise<OfflinePaymentRow | null>;
  insertOrder(row: OfflineOrderRow): Promise<boolean>;
  insertPayment(row: OfflinePaymentRow): Promise<boolean>;
  listOrders(): Promise<OfflineOrderRow[]>;
  listPayments(): Promise<OfflinePaymentRow[]>;
  updateOrder(clientId: string, patch: OfflineOrderPatch): Promise<void>;
  updatePayment(clientId: string, patch: OfflinePaymentPatch): Promise<void>;
  pendingCount(): Promise<number>;
}
