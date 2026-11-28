import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { PosCartLine } from "@restaurant-pos/pos-core";
import type { CreateOrderInput, RecordPaymentInput } from "@restaurant-pos/validation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildOfflineSaleRows,
  enqueueOfflineSale,
  retryDelayMs,
} from "@/features/offline/queue";
import type {
  OfflineOrderPatch,
  OfflineOrderRow,
  OfflinePaymentPatch,
  OfflinePaymentRow,
  QueueDatabase,
} from "@/features/offline/types";
import { flushOfflineQueue } from "@/features/offline/worker";
import {
  buildCreateOrderInput,
  createOrderIdentity,
  postCreateOrder,
} from "@/lib/api/orders";
import {
  changeDueMinor,
  postPayment,
  quickCashAmounts,
} from "@/lib/api/payments";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const { posApiMock } = vi.hoisted(() => ({
  posApiMock: {
    post: vi.fn(async () => ({ id: "srv-order-1" })),
  },
}));

vi.mock("@/lib/api/client", () => ({
  posApi: posApiMock,
  posRequest: async (operation: () => Promise<unknown>) => operation(),
}));

const CLIENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function cartLine(overrides: Partial<PosCartLine> = {}): PosCartLine {
  return {
    key: "line-1",
    menuItemId: "menu-1",
    name: "Dosa",
    variantId: undefined,
    variantName: null,
    addonIds: [],
    addonNames: [],
    unitPriceMinor: 12_000,
    addonTotalMinor: 500,
    quantity: 2,
    taxRule: { cgstRate: 2.5, sgstRate: 2.5, igstRate: 0, mode: "EXCLUSIVE", interState: false },
    isVeg: true,
    ...overrides,
  };
}

function orderInput(clientId = CLIENT_ID, menuItemId = "menu-1"): CreateOrderInput {
  return buildCreateOrderInput({
    lines: [cartLine({ key: `line-${menuItemId}`, menuItemId })],
    identity: { clientId, idempotencyKey: clientId },
    branchId: "branch-1",
    orderType: "DINE_IN",
    lineDiscounts: { [`line-${menuItemId}`]: 1_000 },
    billDiscountMinor: 500,
    serviceChargeMinor: 0,
    deliveryChargeMinor: 0,
  });
}

function paymentInput(orderId = CLIENT_ID, key = orderId): RecordPaymentInput {
  return {
    orderId,
    method: "CASH",
    amountMinor: 24_000,
    idempotencyKey: key,
  };
}

/** In-memory stand-in for the expo-sqlite queue with the same UNIQUE contract. */
class MemoryQueueDatabase implements QueueDatabase {
  readonly orders = new Map<string, OfflineOrderRow>();
  readonly payments = new Map<string, OfflinePaymentRow>();

  async init(): Promise<void> {}
  async transaction<T>(task: () => Promise<T>): Promise<T> {
    return task();
  }
  async getOrder(clientId: string): Promise<OfflineOrderRow | null> {
    return this.orders.get(clientId) ?? null;
  }
  async getPayment(clientId: string): Promise<OfflinePaymentRow | null> {
    return this.payments.get(clientId) ?? null;
  }
  async insertOrder(row: OfflineOrderRow): Promise<boolean> {
    if (this.orders.has(row.clientId)) return false;
    this.orders.set(row.clientId, { ...row });
    return true;
  }
  async insertPayment(row: OfflinePaymentRow): Promise<boolean> {
    if (this.payments.has(row.clientId)) return false;
    this.payments.set(row.clientId, { ...row });
    return true;
  }
  async listOrders(): Promise<OfflineOrderRow[]> {
    return [...this.orders.values()];
  }
  async listPayments(): Promise<OfflinePaymentRow[]> {
    return [...this.payments.values()];
  }
  async updateOrder(clientId: string, patch: OfflineOrderPatch): Promise<void> {
    const row = this.orders.get(clientId);
    if (row) this.orders.set(clientId, { ...row, ...patch });
  }
  async updatePayment(clientId: string, patch: OfflinePaymentPatch): Promise<void> {
    const row = this.payments.get(clientId);
    if (row) this.payments.set(clientId, { ...row, ...patch });
  }
  async pendingCount(): Promise<number> {
    return (
      [...this.orders.values()].filter((row) => row.status !== "SYNCED").length +
      [...this.payments.values()].filter((row) => row.status !== "SYNCED").length
    );
  }
}

describe("checkout order body mapping", () => {
  it("uses the shared createOrderSchema shape in integer minor units", () => {
    const identity = createOrderIdentity(() => CLIENT_ID);
    expect(identity).toEqual({ clientId: CLIENT_ID, idempotencyKey: CLIENT_ID });

    const body = orderInput();
    expect(body).toMatchObject({
      branchId: "branch-1",
      clientId: CLIENT_ID,
      idempotencyKey: CLIENT_ID,
      type: "DINE_IN",
      orderDiscountMinor: 500,
      items: [
        {
          menuItemId: "menu-1",
          quantity: 2,
          unitPriceMinor: 12_000,
          addonTotalMinor: 500,
          discountMinor: 1_000,
        },
      ],
    });
    // Line discount is clamped to the gross value of the line.
    expect(body.items[0]?.discountMinor).toBe(1_000);
    expect(body.items[0]?.taxRule.cgstRate).toBe(2.5);
  });

  it("does not send a walk-in placeholder as a customer relation", () => {
    const body = buildCreateOrderInput({
      lines: [cartLine()],
      identity: { clientId: CLIENT_ID, idempotencyKey: CLIENT_ID },
      branchId: "branch-1",
      orderType: "TAKEAWAY",
      customerId: "walk-in",
    });
    expect(body.customerId).toBeUndefined();
    expect(body.type).toBe("TAKEAWAY");
  });
});

describe("checkout idempotency headers", () => {
  beforeEach(() => vi.clearAllMocks());

  it("posts the order with the clientId as idempotency key and header", async () => {
    const body = orderInput();
    await postCreateOrder(body);

    expect(posApiMock.post).toHaveBeenCalledWith(
      "/orders",
      expect.objectContaining({ clientId: CLIENT_ID, idempotencyKey: CLIENT_ID }),
      { headers: { "Idempotency-Key": CLIENT_ID } },
    );
  });

  it("posts the payment with a UUID idempotency header", async () => {
    await postPayment(paymentInput());

    expect(posApiMock.post).toHaveBeenCalledWith(
      "/payments",
      expect.objectContaining({ orderId: CLIENT_ID, amountMinor: 24_000, method: "CASH" }),
      { "Idempotency-Key": CLIENT_ID },
    );
  });
});

describe("cash change calculation", () => {
  it("keeps change in integer minor units", () => {
    expect(changeDueMinor(24_000, 25_000)).toBe(1_000);
    expect(changeDueMinor(24_000, 24_000)).toBe(0);
    expect(changeDueMinor(24_000, 23_999)).toBe(-1);
  });

  it("offers exact cash and round-up quick amounts", () => {
    expect(quickCashAmounts(24_000)).toEqual([24_000, 30_000, 50_000, 100_000]);
  });
});

describe("offline queue dedupe and replay order", () => {
  it("stores one order/payment pair per clientId", async () => {
    const db = new MemoryQueueDatabase();
    const rows = buildOfflineSaleRows({
      order: orderInput(),
      payment: paymentInput(),
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    expect(await enqueueOfflineSale(db, rows)).toBe(true);
    expect(await enqueueOfflineSale(db, rows)).toBe(false);
    expect(db.orders.size).toBe(1);
    expect(db.payments.size).toBe(1);
    expect([...db.payments.values()][0]?.orderClientId).toBe(CLIENT_ID);
    expect(await db.pendingCount()).toBe(2);
  });

  it("retries the oldest order first and never pays before its order", async () => {
    const db = new MemoryQueueDatabase();
    const secondId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    await enqueueOfflineSale(db, buildOfflineSaleRows({
      order: orderInput(CLIENT_ID, "menu-1"),
      payment: paymentInput(CLIENT_ID),
      createdAt: "2026-01-01T00:00:00.000Z",
    }));
    await enqueueOfflineSale(db, buildOfflineSaleRows({
      order: orderInput(secondId, "menu-2"),
      payment: paymentInput(secondId),
      createdAt: "2026-01-01T00:00:01.000Z",
    }));

    const postOrder = vi.fn()
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce({ id: "srv-order-1" })
      .mockResolvedValueOnce({ id: "srv-order-2" });
    const postPayment = vi.fn(async (_input: RecordPaymentInput) => ({ ok: true }));

    const first = await flushOfflineQueue({
      db,
      postOrder,
      postPayment,
      isOnline: () => true,
      now: () => 1_000,
    });
    expect(first.blocked).toBe(true);
    expect(postOrder).toHaveBeenCalledTimes(1);
    expect(postOrder.mock.calls[0]?.[0].items[0].menuItemId).toBe("menu-1");
    expect(postPayment).not.toHaveBeenCalled();
    expect(db.orders.get(CLIENT_ID)).toMatchObject({ attempts: 1, status: "PENDING" });

    const second = await flushOfflineQueue({
      db,
      postOrder,
      postPayment,
      isOnline: () => true,
      now: () => 3_000,
    });
    expect(second).toMatchObject({ ordersSynced: 2, paymentsSynced: 2, blocked: false });
    expect(postOrder.mock.calls.map((call) => call[0].items[0].menuItemId)).toEqual([
      "menu-1",
      "menu-1",
      "menu-2",
    ]);
    expect(postPayment.mock.calls.map((call) => call[0].orderId)).toEqual([
      "srv-order-1",
      "srv-order-2",
    ]);
    expect(await db.pendingCount()).toBe(0);
  });

  it("uses exponential backoff capped at one minute", () => {
    expect(retryDelayMs(1)).toBe(2_000);
    expect(retryDelayMs(2)).toBe(4_000);
    expect(retryDelayMs(3)).toBe(8_000);
    expect(retryDelayMs(20)).toBe(60_000);
  });
});

describe("checkout branch guard", () => {
  it("refuses to submit a sale with a placeholder branch", () => {
    const source = readFileSync(path.join(root, "src/features/checkout/CheckoutScreen.tsx"), "utf8");
    expect(source).toContain("No branch is available. Sync branches before taking payment.");
    expect(source).not.toContain('"default"');
  });
});
