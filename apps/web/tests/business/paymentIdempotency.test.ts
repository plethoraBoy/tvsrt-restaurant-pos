import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function sourceFor(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), "src", relativePath), "utf8");
}

const UUID_HEADER = '"Idempotency-Key"';

describe("payment idempotency keys", () => {
  it("creates one UUID when the order payment dialog opens and reuses it on retry", () => {
    const source = sourceFor("app/[locale]/(app)/orders/page.tsx");

    expect(source).toContain('import { createUuid } from "@restaurant-pos/business-logic"');
    expect(source).toContain("setPaymentKey(createUuid())");
    expect(source).toContain(`${UUID_HEADER}: paymentKey`);
    expect(source).toContain("if (!payOrder || !paymentKey) throw new Error");
    expect(source).toContain("setPaymentKey(null)");
    expect(source).not.toContain("randomUUID");
  });

  it("stores the refund UUID with the pending submission instead of regenerating it", () => {
    const source = sourceFor("app/[locale]/(app)/refunds/page.tsx");

    expect(source).toContain('import { createUuid } from "@restaurant-pos/business-logic"');
    expect(source).toContain("idempotencyKey: string;");
    expect(source).toContain("setPendingRefund({ payload: result.payload, idempotencyKey: createUuid() })");
    expect(source).toContain(`${UUID_HEADER}: idempotencyKey`);
    expect(source).toContain("refund.mutateAsync(pendingRefund)");
    expect(source).toContain("Keep the pending attempt so a retry reuses its idempotency key.");
    expect(source).not.toContain("newIdempotencyKey");
    expect(source).not.toContain("randomUUID");
  });
});
