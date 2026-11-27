import { describe, expect, it } from "vitest";
import { preferencesSchema, queueOperationSchema, receiptSchema } from "../src/shared/contract";

describe("desktop IPC contracts", () => {
  it("rejects malformed receipt requests", () => {
    const result = receiptSchema.safeParse({
      orderId: "order-1",
      orderNumber: "A1",
      width: "58mm",
      lines: [{ label: "Dosa" }],
      subtotalMinor: -1,
      taxMinor: 0,
      totalMinor: 0
    });
    expect(result.success).toBe(false);
  });

  it("accepts shared theme and locale values", () => {
    const result = preferencesSchema.safeParse({ appearance: "dark", locale: "ta" });
    expect(result.success).toBe(true);
  });

  it("requires an idempotency key for queued payments", () => {
    const result = queueOperationSchema.safeParse({
      type: "RECORD_PAYMENT",
      payload: { orderId: "order-1", method: "CASH", amountMinor: 100 }
    });
    expect(result.success).toBe(false);
  });
});
