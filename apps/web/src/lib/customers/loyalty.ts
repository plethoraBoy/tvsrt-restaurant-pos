import type { CustomerSummary, LoyaltyRedemptionPayload } from "./types";

export type RedemptionError =
  | "selectCustomer"
  | "invalidPoints"
  | "nonPositivePoints"
  | "insufficientPoints";

export type RedemptionValidation =
  | { ok: true; payload: LoyaltyRedemptionPayload }
  | { ok: false; error: RedemptionError };

/** Parses a non-negative whole number of points. Returns null for anything else. */
export function parsePoints(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** Loyalty balances are decimal in the database; only whole points can be redeemed. */
export function availablePoints(customer: CustomerSummary | null | undefined): number {
  const value = Number(customer?.loyaltyPoints ?? 0);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function validateRedemption(
  rawPoints: string,
  customer: CustomerSummary | null | undefined,
): RedemptionValidation {
  if (!customer?.id) return { ok: false, error: "selectCustomer" };

  const points = parsePoints(rawPoints);
  if (points === null) return { ok: false, error: "invalidPoints" };
  if (points === 0) return { ok: false, error: "nonPositivePoints" };
  if (points > availablePoints(customer)) {
    return { ok: false, error: "insufficientPoints" };
  }

  return { ok: true, payload: { points, type: "REDEEM" } };
}
