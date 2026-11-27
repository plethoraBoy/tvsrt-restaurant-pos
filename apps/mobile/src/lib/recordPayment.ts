import { API_ROUTES } from "@restaurant-pos/configuration";
import type { RecordPaymentInput } from "@restaurant-pos/validation";
import { api } from "./api";
import { toBackendPaymentBody } from "./orderMappers";
import { paymentHeaders, resolvePaymentKey } from "./paymentIdempotency";

export interface PaymentRequestOptions {
  /** Persist a repaired key before replaying so all retries reuse it. */
  onKeyResolved?: (key: string) => void | Promise<void>;
}

/**
 * Single POST /payments call site. The UUID key is resolved once per logical
 * attempt: valid keys are reused, malformed legacy queue entries are repaired
 * and reported back for persistence before the request is sent.
 */
export async function postRecordPayment(
  input: RecordPaymentInput,
  options: PaymentRequestOptions = {},
): Promise<Record<string, unknown>> {
  const { key, normalized } = resolvePaymentKey(input.idempotencyKey);
  if (normalized) await options.onKeyResolved?.(key);
  return api.post<Record<string, unknown>>(API_ROUTES.payments, toBackendPaymentBody(input), {
    headers: paymentHeaders(key),
  });
}
