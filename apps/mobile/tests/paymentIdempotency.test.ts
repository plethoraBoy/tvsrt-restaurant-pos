import type { OfflineOperation } from "@restaurant-pos/types";
import type { RecordPaymentInput } from "@restaurant-pos/validation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPaymentKey,
  isValidPaymentKey,
  resolvePaymentKey,
} from "@/lib/paymentIdempotency";
import { postRecordPayment } from "@/lib/recordPayment";
import { dispatchOfflineOperation } from "@/lib/syncDispatcher";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    post: vi.fn(async () => ({ ok: true })),
    patch: vi.fn(async () => undefined),
    request: vi.fn(async () => undefined),
  },
}));

vi.mock("@/lib/api", () => ({ api: apiMock }));

const KEY_A = "11111111-1111-4111-8111-111111111111";
const KEY_B = "22222222-2222-4222-8222-222222222222";

function paymentInput(key: string): RecordPaymentInput {
  return {
    orderId: "order-1",
    method: "CARD",
    amountMinor: 2500,
    idempotencyKey: key,
  };
}

function queuedPayment(key: string): OfflineOperation {
  return {
    id: "op-payment",
    idempotencyKey: key,
    type: "RECORD_PAYMENT",
    payload: paymentInput(key),
    createdAt: "2026-01-01T00:00:00.000Z",
    attempts: 0,
    status: "PENDING",
  };
}

describe("payment idempotency keys", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reuses a valid key and creates distinct keys for new attempts", () => {
    expect(resolvePaymentKey(KEY_A)).toEqual({ key: KEY_A, normalized: false });
    expect(isValidPaymentKey(KEY_A)).toBe(true);
    expect(isValidPaymentKey("not-a-uuid")).toBe(false);
    expect(createPaymentKey()).not.toBe(createPaymentKey());
    expect(isValidPaymentKey(createPaymentKey())).toBe(true);
  });

  it("repairs missing or malformed keys with a fresh UUID", () => {
    expect(resolvePaymentKey(undefined, () => KEY_A)).toEqual({ key: KEY_A, normalized: true });
    expect(resolvePaymentKey("legacy-key", () => KEY_B)).toEqual({ key: KEY_B, normalized: true });
  });

  it("sends the logical attempt key as a UUID header on POST /payments", async () => {
    await postRecordPayment(paymentInput(KEY_A));

    expect(apiMock.post).toHaveBeenCalledWith(
      "/payments",
      expect.objectContaining({ orderId: "order-1", amount: 25 }),
      expect.objectContaining({ headers: { "Idempotency-Key": KEY_A } }),
    );
  });

  it("returns a repaired key before sending so the caller can persist it", async () => {
    const onKeyResolved = vi.fn();
    await postRecordPayment(paymentInput("legacy-key"), { onKeyResolved });

    const repaired = onKeyResolved.mock.calls[0]?.[0] as string;
    expect(onKeyResolved).toHaveBeenCalledOnce();
    expect(isValidPaymentKey(repaired)).toBe(true);
    expect(apiMock.post).toHaveBeenCalledWith(
      "/payments",
      expect.any(Object),
      expect.objectContaining({ headers: { "Idempotency-Key": repaired } }),
    );
  });

  it("replays a queued payment with the persisted key", async () => {
    await dispatchOfflineOperation(queuedPayment(KEY_A));

    expect(apiMock.post).toHaveBeenCalledWith(
      "/payments",
      expect.any(Object),
      expect.objectContaining({ headers: { "Idempotency-Key": KEY_A } }),
    );
  });

  it("persists a repaired queued key so every replay of that attempt reuses it", async () => {
    const operation = queuedPayment("legacy-key");
    const onKeyResolved = vi.fn();

    await dispatchOfflineOperation(operation, { onKeyResolved });

    const repaired = onKeyResolved.mock.calls[0]?.[0] as string;
    expect(isValidPaymentKey(repaired)).toBe(true);
    expect(apiMock.post).toHaveBeenCalledWith(
      "/payments",
      expect.any(Object),
      expect.objectContaining({ headers: { "Idempotency-Key": repaired } }),
    );

    vi.clearAllMocks();
    await dispatchOfflineOperation({ ...operation, idempotencyKey: repaired });

    expect(apiMock.post).toHaveBeenCalledWith(
      "/payments",
      expect.any(Object),
      expect.objectContaining({ headers: { "Idempotency-Key": repaired } }),
    );
  });
});
