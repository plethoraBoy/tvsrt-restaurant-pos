/**
 * Source: packages/pos-core/src/order.ts and packages/business-logic/src/money.ts.
 * Sell cart maths. Every amount is an integer minor unit; no float ever
 * reaches the store or the UI.
 */

import { cartLineKey, type PosCartLine } from "@restaurant-pos/pos-core";
import type { TaxRule } from "@restaurant-pos/types";
import type { SellProduct, SellVariant } from "@/lib/api/products";

export const NEUTRAL_TAX_RULE: TaxRule = {
  cgstRate: 0,
  sgstRate: 0,
  igstRate: 0,
  mode: "EXCLUSIVE",
  interState: false,
};

/** Server-provided totals override local tax/price arithmetic when present. */
export interface SellServerTotals {
  subtotalMinor?: number;
  taxMinor?: number;
  cgstMinor?: number;
  sgstMinor?: number;
  igstMinor?: number;
  totalMinor?: number;
}

export interface SellTotals {
  itemCount: number;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  cgstMinor: number;
  sgstMinor: number;
  igstMinor: number;
  totalMinor: number;
  /** True when the tax/breakdown came from the server, not local arithmetic. */
  serverProvided: boolean;
}

export type LineDiscountMap = Readonly<Record<string, number>>;

export interface SellTotalsInput {
  lines: readonly PosCartLine[];
  billDiscountMinor?: number;
  lineDiscounts?: LineDiscountMap;
  serverTotals?: SellServerTotals | null;
}

function clampMinor(value: number, max: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.round(value), Math.max(0, Math.round(max)));
}

export function lineGrossMinor(line: PosCartLine): number {
  return (line.unitPriceMinor + line.addonTotalMinor) * line.quantity;
}

export function lineDiscountMinor(line: PosCartLine, lineDiscounts: LineDiscountMap = {}): number {
  return clampMinor(line.discountMinor ?? lineDiscounts[line.key] ?? 0, lineGrossMinor(line));
}

export function calculateSellTotals({
  lines,
  billDiscountMinor = 0,
  lineDiscounts = {},
  serverTotals = null,
}: SellTotalsInput): SellTotals {
  let subtotalMinor = 0;
  let itemCount = 0;
  let lineDiscount = 0;
  for (const line of lines) {
    const gross = lineGrossMinor(line);
    subtotalMinor += gross;
    itemCount += line.quantity;
    lineDiscount += lineDiscountMinor(line, lineDiscounts);
  }
  const billDiscount = clampMinor(billDiscountMinor, subtotalMinor - lineDiscount);
  const discountMinor = lineDiscount + billDiscount;

  const cgstMinor = Math.max(0, Math.round(serverTotals?.cgstMinor ?? 0));
  const sgstMinor = Math.max(0, Math.round(serverTotals?.sgstMinor ?? 0));
  const igstMinor = Math.max(0, Math.round(serverTotals?.igstMinor ?? 0));
  const partsTax = cgstMinor + sgstMinor + igstMinor;
  const taxMinor = serverTotals
    ? Math.max(0, Math.round(serverTotals.taxMinor ?? partsTax))
    : 0;
  const totalMinor = serverTotals?.totalMinor !== undefined && serverTotals?.totalMinor !== null
    ? Math.max(0, Math.round(serverTotals.totalMinor))
    : Math.max(0, subtotalMinor - discountMinor + taxMinor);

  return {
    itemCount,
    subtotalMinor,
    discountMinor,
    taxMinor,
    cgstMinor,
    sgstMinor,
    igstMinor,
    totalMinor,
    serverProvided: Boolean(serverTotals),
  };
}

/** Parse a rupee text field into integer paise (accepts "12", "12.5", "12.50"). */
export function parseMoneyInputToMinor(text: string): number {
  const cleaned = text.replace(/[^0-9.]/g, "");
  const [whole = "", fraction = ""] = cleaned.split(".");
  const rupees = Number(whole || "0");
  const paise = Number(`${fraction}00`.slice(0, 2) || "0");
  if (!Number.isFinite(rupees) || !Number.isFinite(paise)) return 0;
  return Math.max(0, Math.round(rupees) * 100 + Math.round(paise));
}

/** Format integer paise for a rupee input field; zero stays empty. */
export function formatMinorForInput(minor: number): string {
  return minor > 0 ? (minor / 100).toFixed(2) : "";
}

/** Build a cart line from a catalog product, preserving integer minor units. */
export function toCartLine(product: SellProduct, variant: SellVariant | null | undefined, quantity = 1): PosCartLine {
  return {
    key: cartLineKey(product.id, variant?.id, []),
    menuItemId: product.id,
    name: product.name,
    variantId: variant?.id,
    variantName: variant?.name ?? null,
    addonIds: [],
    addonNames: [],
    unitPriceMinor: product.priceMinor + (variant?.priceDeltaMinor ?? 0),
    addonTotalMinor: 0,
    quantity: Math.max(1, Math.floor(quantity) || 1),
    taxRule: NEUTRAL_TAX_RULE,
    isVeg: product.isVeg,
  };
}
