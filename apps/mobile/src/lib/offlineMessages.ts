import type { Locale } from "@restaurant-pos/configuration";
import type { OfflineOperation, SyncStatus } from "@restaurant-pos/types";
import { translate } from "@/lib/i18n";

/** Stable shared keys used for queued-operation types in mobile UI. */
export const OFFLINE_OPERATION_LABEL_KEYS: Record<OfflineOperation["type"], string> = {
  CREATE_ORDER: "orders.title",
  UPDATE_KITCHEN_STATUS: "nav.kitchenShort",
  RECORD_PAYMENT: "notifications.kinds.payment",
  UPDATE_TABLE: "nav.tables",
  STOCK_ADJUSTMENT: "inventory.actions.adjust",
};

/** Stable shared keys for persisted sync statuses. */
export const SYNC_STATUS_LABEL_KEYS: Record<SyncStatus, string> = {
  PENDING: "syncStatus.status.pending",
  SYNCING: "syncStatus.status.syncing",
  SYNCED: "syncStatus.status.synced",
  CONFLICT: "syncStatus.status.conflict",
  FAILED: "syncStatus.status.failed",
};

export function offlineOperationLabel(locale: Locale, type: OfflineOperation["type"]): string {
  return translate(locale, OFFLINE_OPERATION_LABEL_KEYS[type] ?? "syncStatus.status.pending");
}

export function syncStatusLabel(locale: Locale, status: SyncStatus): string {
  return translate(locale, SYNC_STATUS_LABEL_KEYS[status] ?? "syncStatus.status.pending");
}
