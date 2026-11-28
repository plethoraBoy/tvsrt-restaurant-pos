/** Source: packages/validation/src/index.ts and apps/web/src/lib/pos/checkout.ts. */
import { createUuid } from "@restaurant-pos/business-logic";
import { recordPaymentSchema } from "@restaurant-pos/validation";

type IdFactory = () => string;

const paymentKeySchema = recordPaymentSchema.shape.idempotencyKey;

/** Use the same UUID validator as the shared payment contract. */
export function isValidPaymentKey(value: unknown): value is string {
  return paymentKeySchema.safeParse(value).success;
}

/** Create a fresh key for a new logical payment or refund attempt. */
export function createPaymentKey(idFactory: IdFactory = createUuid): string {
  const generated = idFactory();
  return isValidPaymentKey(generated) ? generated : createUuid();
}

/**
 * Reuse a valid stored key so retries stay idempotent. A missing or malformed
 * key is replaced with a fresh UUID; callers must persist the returned key so
 * later retries of the same logical attempt reuse it.
 */
export function resolvePaymentKey(
  value: unknown,
  idFactory: IdFactory = createUuid,
): { key: string; normalized: boolean } {
  if (isValidPaymentKey(value)) return { key: value, normalized: false };
  return { key: createPaymentKey(idFactory), normalized: true };
}

export function paymentHeaders(key: string): Record<string, string> {
  return { "Idempotency-Key": key };
}
