import { PERMISSIONS, hasPermission as coreHasPermission } from "@restaurant-pos/shared";

/**
 * Mobile access policy.
 *
 * Roles and grants are NOT defined here. The strings below only bind an existing
 * mobile route or action to a permission key from the backend's Role Management
 * vocabulary (`@restaurant-pos/shared`). The effective grant list is returned by
 * `POST /auth/login` and `GET /auth/me` and is supplied by AccessProvider.
 */

export const ROUTE_PERMISSIONS = {
  "/dashboard": PERMISSIONS.dashboard.view,
  "/pos": PERMISSIONS.orders.create,
  "/orders": PERMISSIONS.orders.view,
  "/order-detail": PERMISSIONS.orders.view,
  "/kitchen": PERMISSIONS.kitchen.view,
  "/menu": PERMISSIONS.menu.view,
  "/tables": PERMISSIONS.tables.view,
  "/customers": PERMISSIONS.customers.view,
  "/inventory": PERMISSIONS.inventory.view,
  "/staff": PERMISSIONS.staff.view,
  "/settings": PERMISSIONS.settings.view,
} as const;

export type ProtectedRoute = keyof typeof ROUTE_PERMISSIONS;

export function permissionForRoute(pathname: string): string | null {
  const normalized = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  if (normalized === "/") return null;
  return ROUTE_PERMISSIONS[normalized as ProtectedRoute] ?? null;
}

/** Highest-priority authorized tabs. Everything else goes into the More menu. */
export const PRIMARY_TAB_ORDER = [
  "/dashboard",
  "/pos",
  "/orders",
  "/kitchen",
  "/inventory",
  "/customers",
] as const;

export const MAX_VISIBLE_TABS = 5;

export interface ModuleDefinition {
  route: ProtectedRoute;
  permission: string;
  labelKey: string;
  icon: string;
  shortLabelKey?: string;
}

/**
 * Every routable module the mobile client supports, in priority order.
 * Visibility is decided exclusively by `can(permission)` at runtime.
 */
export const MOBILE_MODULES: readonly ModuleDefinition[] = [
  { route: "/dashboard", permission: PERMISSIONS.dashboard.view, labelKey: "nav.dashboard", icon: "view-dashboard" },
  { route: "/pos", permission: PERMISSIONS.orders.create, labelKey: "nav.pos", shortLabelKey: "nav.posShort", icon: "point-of-sale" },
  { route: "/orders", permission: PERMISSIONS.orders.view, labelKey: "nav.orders", icon: "clipboard-list" },
  { route: "/kitchen", permission: PERMISSIONS.kitchen.view, labelKey: "nav.kitchen", shortLabelKey: "nav.kitchenShort", icon: "chef-hat" },
  { route: "/inventory", permission: PERMISSIONS.inventory.view, labelKey: "nav.inventory", icon: "warehouse" },
  { route: "/customers", permission: PERMISSIONS.customers.view, labelKey: "nav.customers", icon: "account-group" },
  { route: "/tables", permission: PERMISSIONS.tables.view, labelKey: "nav.tables", icon: "table-furniture" },
  { route: "/menu", permission: PERMISSIONS.menu.view, labelKey: "nav.menu", icon: "silverware-fork-knife" },
  { route: "/staff", permission: PERMISSIONS.staff.view, labelKey: "nav.staff", icon: "account-tie" },
  { route: "/settings", permission: PERMISSIONS.settings.view, labelKey: "nav.settings", icon: "cog-outline" },
];

/**
 * Action-level bindings. A screen can be visible through a `view` grant while
 * individual mutations still require the matching create/update/manage grant.
 */
export const ACTION_PERMISSIONS = {
  createOrder: PERMISSIONS.orders.create,
  updateOrder: PERMISSIONS.orders.update,
  advanceKitchen: PERMISSIONS.kitchen.update,
  manageMenu: PERMISSIONS.menu.manage,
  manageTables: PERMISSIONS.tables.manage,
  manageInventory: PERMISSIONS.inventory.manage,
  manageCustomers: PERMISSIONS.customers.manage,
  recordPayment: PERMISSIONS.payments.create,
  manageSettings: PERMISSIONS.settings.manage,
} as const;

/** Offline mode never invents permissions: it reuses the last server-issued grants. */
export const PERMISSION_CACHE_KEY = "skyview_pos_effective_permissions";

export function canWith(granted: readonly string[] | null | undefined, permission: string): boolean {
  return coreHasPermission(granted ?? [], permission);
}

function positionInPrimaryTabs(route: string): number {
  const index = (PRIMARY_TAB_ORDER as readonly string[]).indexOf(route);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

/**
 * Build the bottom navigation from the effective backend grants only.
 * Unknown grants (`null`) produce no tabs: navigation must fail closed.
 */
export function modulesForGrants(granted: readonly string[] | null | undefined): readonly ModuleDefinition[] {
  if (!granted || granted.length === 0) return [];
  return MOBILE_MODULES.filter((module) => canWith(granted, module.permission)).sort(
    (a, b) => positionInPrimaryTabs(a.route) - positionInPrimaryTabs(b.route),
  );
}

export function visibleTabsForGrants(
  granted: readonly string[] | null | undefined,
  maxVisible = MAX_VISIBLE_TABS,
): readonly ModuleDefinition[] {
  return modulesForGrants(granted).slice(0, maxVisible);
}

/** Authorized modules that stay routable from the More screen, but hidden as tabs. */
export function overflowTabsForGrants(
  granted: readonly string[] | null | undefined,
): readonly ModuleDefinition[] {
  const visible = new Set(visibleTabsForGrants(granted).map((module) => module.route));
  return modulesForGrants(granted).filter((module) => !visible.has(module.route));
}
