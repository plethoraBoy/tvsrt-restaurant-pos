/** Source: packages/business-logic/src/money.ts and packages/shared/src/i18n.ts. */
import type { Locale } from "@restaurant-pos/configuration";
import type { MoneyMinor } from "@restaurant-pos/types";
import { formatCurrency, formatNumber, resolveLocale } from "@restaurant-pos/shared";

/** Format integer minor units with the shared INR currency formatter. */
export function formatMoney(minor: MoneyMinor | undefined | null, locale: Locale = "en"): string {
  return formatCurrency((minor ?? 0) / 100, resolveLocale(locale));
}

/** Format quantities with the shared locale-aware number formatter. */
export function formatQuantity(value: number, locale: Locale = "en"): string {
  return formatNumber(value, resolveLocale(locale), { maximumFractionDigits: 2 });
}
