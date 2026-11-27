import { formatCurrency, formatNumber } from "@restaurant-pos/shared";
import { describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n";
import {
  offlineOperationLabel,
  syncStatusLabel,
  SYNC_STATUS_LABEL_KEYS,
} from "@/lib/offlineMessages";
import { formatMoney, formatQuantity } from "@/lib/money";
import { useOfflineStore } from "@/stores/offline";
import type { OfflineOperation } from "@restaurant-pos/types";

describe("offline and status labels", () => {
  it("uses shared keys for queued operation titles", () => {
    expect(offlineOperationLabel("en", "CREATE_ORDER")).toBe(translate("en", "orders.title"));
    expect(offlineOperationLabel("ta", "CREATE_ORDER")).toBe(translate("ta", "orders.title"));
    expect(offlineOperationLabel("ta", "UPDATE_TABLE")).toBe(translate("ta", "nav.tables"));
  });

  it("uses shared keys for sync statuses", () => {
    expect(SYNC_STATUS_LABEL_KEYS.FAILED).toBe("syncStatus.status.failed");
    expect(syncStatusLabel("en", "PENDING")).toBe("Pending");
    expect(syncStatusLabel("ta", "PENDING")).toBe("நிலுவையில்");
    expect(syncStatusLabel("ta", "FAILED")).toBe("தோல்வி");
  });

  it("formats money and quantities with shared locale-aware formatters", () => {
    expect(formatMoney(123450, "en")).toBe(formatCurrency(1234.5, "en"));
    expect(formatMoney(123450, "ta")).toBe(formatCurrency(1234.5, "ta"));
    expect(formatQuantity(12, "en")).toBe(formatNumber(12, "en", { maximumFractionDigits: 2 }));
    expect(formatQuantity(12, "ta")).toBe(formatNumber(12, "ta", { maximumFractionDigits: 2 }));
  });

  it("re-queues exhausted operations on an explicit retry", async () => {
    const failed: OfflineOperation = {
      id: "op-1",
      idempotencyKey: "key-1",
      type: "STOCK_ADJUSTMENT",
      payload: {},
      createdAt: "2026-01-01T00:00:00.000Z",
      attempts: 5,
      status: "FAILED",
      lastError: "api.errors.internal",
    };
    const pending: OfflineOperation = { ...failed, id: "op-2", status: "PENDING", attempts: 1 };
    useOfflineStore.setState({ operations: [failed, pending], syncing: false });

    await useOfflineStore.getState().retryFailed();

    const operations = useOfflineStore.getState().operations;
    expect(operations[0]).toMatchObject({ id: "op-1", attempts: 0, status: "PENDING" });
    expect(operations[0]?.lastError).toBeUndefined();
    expect(operations[1]).toMatchObject({ id: "op-2", attempts: 1, status: "PENDING" });
    useOfflineStore.setState({ operations: [], syncing: false });
  });
});
