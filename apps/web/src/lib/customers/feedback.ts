import type { CustomerFeedbackPayload, CustomerSummary } from "./types";

export const MAX_FEEDBACK_COMMENT_LENGTH = 500;

export type FeedbackError = "selectCustomer" | "invalidRating" | "commentTooLong";

export type FeedbackValidation =
  | { ok: true; payload: CustomerFeedbackPayload }
  | { ok: false; error: FeedbackError };

export function validateFeedback(
  customer: CustomerSummary | null | undefined,
  rating: number,
  comment: string,
): FeedbackValidation {
  if (!customer?.id) return { ok: false, error: "selectCustomer" };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, error: "invalidRating" };
  }

  const trimmed = comment.trim();
  if (trimmed.length > MAX_FEEDBACK_COMMENT_LENGTH) {
    return { ok: false, error: "commentTooLong" };
  }

  return {
    ok: true,
    payload: { customerId: customer.id, rating, comment: trimmed || undefined },
  };
}
