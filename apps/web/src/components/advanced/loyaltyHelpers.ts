import type { LoyaltyConfig } from "./types";
import { isRecord, round, toNumber } from "./utils";

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  earnRate: 1,
  redeemRate: 1,
  minRedeemPoints: 100,
  expiryDays: 365,
  active: true,
};

/** Accepts bare config objects as well as `{ config: {...} }` envelopes. */
export function normalizeLoyaltyConfig(data: unknown): LoyaltyConfig {
  const source = isRecord(data) && isRecord(data.config) ? data.config : data;
  if (!isRecord(source)) return { ...DEFAULT_LOYALTY_CONFIG };

  const minRedeemPoints = toNumber(source.minRedeemPoints ?? source.minRedeem);
  return {
    earnRate: toNumber(source.earnRate),
    redeemRate: toNumber(source.redeemRate),
    minRedeemPoints,
    expiryDays: toNumber(source.expiryDays),
    active: typeof source.active === "boolean" ? source.active : true,
  };
}

/** Field-name keys of invalid values, ready to show next to each input. */
export function validateLoyaltyConfig(config: LoyaltyConfig): Partial<Record<keyof LoyaltyConfig, string>> {
  const errors: Partial<Record<keyof LoyaltyConfig, string>> = {};
  if (!Number.isFinite(config.earnRate) || config.earnRate <= 0) errors.earnRate = "must be greater than 0";
  if (!Number.isFinite(config.redeemRate) || config.redeemRate <= 0) errors.redeemRate = "must be greater than 0";
  if (!Number.isFinite(config.minRedeemPoints) || config.minRedeemPoints < 0) {
    errors.minRedeemPoints = "must be 0 or more";
  }
  if (!Number.isFinite(config.expiryDays) || config.expiryDays <= 0) {
    errors.expiryDays = "must be greater than 0";
  }
  return errors;
}

export function normalizeLoyaltyFormValue(field: keyof LoyaltyConfig, value: string): number | boolean {
  if (field === "active") return value === "true";
  return round(toNumber(value), field === "earnRate" || field === "redeemRate" ? 4 : 0);
}
