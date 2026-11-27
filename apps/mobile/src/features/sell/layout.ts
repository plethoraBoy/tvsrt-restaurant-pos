/** Responsive decisions for the Sell screen, kept pure so they are testable. */

import { BREAKPOINTS } from "@/theme/tokens";

export type SellLayout = "phone" | "tablet";

/** 768dp is the design-system tablet breakpoint; the cart becomes a side panel. */
export function sellLayoutForWidth(width: number): SellLayout {
  return width >= BREAKPOINTS.tablet ? "tablet" : "phone";
}

export function isTabletWidth(width: number): boolean {
  return sellLayoutForWidth(width) === "tablet";
}

/** Phone: 2 columns. Tablet: 3, wide tablet/desktop: 4. */
export function productColumnsForWidth(width: number): 2 | 3 | 4 {
  if (width >= BREAKPOINTS.xl) return 4;
  if (width >= BREAKPOINTS.tablet) return 3;
  return 2;
}

export function cartPresentationForWidth(width: number): "sheet" | "panel" {
  return isTabletWidth(width) ? "panel" : "sheet";
}
