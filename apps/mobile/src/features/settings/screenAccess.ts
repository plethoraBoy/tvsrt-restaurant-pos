/**
 * Permission bindings for the new tab screens.
 *
 * Roles and grants still come from the backend (`useAccess`); these strings
 * only bind a screen/action to an existing shared permission key. Nothing here
 * grants access on its own, and unknown/null grant lists fail closed.
 */

import { PERMISSIONS } from "@restaurant-pos/shared";
import { canWith } from "@/lib/access";

export type ScreenKey =
  | "home"
  | "cart"
  | "profile"
  | "dashboard"
  | "sell"
  | "orders"
  | "products"
  | "tables"
  | "kitchen"
  | "customers"
  | "inventory"
  | "reports"
  | "shift"
  | "settings";

export const SCREEN_PERMISSIONS: Record<ScreenKey, string> = {
  home: PERMISSIONS.dashboard.view,
  cart: PERMISSIONS.orders.create,
  profile: PERMISSIONS.dashboard.view,
  dashboard: PERMISSIONS.dashboard.view,
  sell: PERMISSIONS.orders.create,
  orders: PERMISSIONS.orders.view,
  products: PERMISSIONS.menu.view,
  tables: PERMISSIONS.tables.view,
  kitchen: PERMISSIONS.kitchen.view,
  customers: PERMISSIONS.customers.view,
  inventory: PERMISSIONS.inventory.view,
  reports: PERMISSIONS.reports.view,
  shift: PERMISSIONS.staff.view,
  settings: PERMISSIONS.settings.view,
};

/** Product sub-sections keep their own backend-grant checks. */
export const PRODUCT_SECTION_PERMISSIONS = {
  stock: PERMISSIONS.inventory.view,
  lookup: PERMISSIONS.menu.view,
} as const;

export type ProductSection = keyof typeof PRODUCT_SECTION_PERMISSIONS;

export const REFUND_PERMISSION = PERMISSIONS.payments.refund;
export const SHIFT_MANAGE_PERMISSION = PERMISSIONS.staff.manage;

export function canUseScreen(grants: readonly string[] | null | undefined, screen: ScreenKey): boolean {
  return canWith(grants, SCREEN_PERMISSIONS[screen]);
}

export function canUseProductSection(grants: readonly string[] | null | undefined, section: ProductSection): boolean {
  return canWith(grants, PRODUCT_SECTION_PERMISSIONS[section]);
}

export function screensForGrants(grants: readonly string[] | null | undefined): ScreenKey[] {
  return (Object.keys(SCREEN_PERMISSIONS) as ScreenKey[]).filter((screen) => canUseScreen(grants, screen));
}
