import { permissionsForRole, PERMISSIONS } from "@restaurant-pos/shared";
import { describe, expect, it } from "vitest";
import {
  ACTION_PERMISSIONS,
  canWith,
  MAX_VISIBLE_TABS,
  modulesForGrants,
  overflowTabsForGrants,
  permissionForRoute,
  ROUTE_PERMISSIONS,
  visibleTabsForGrants,
} from "@/lib/access";

const routes = (grants: readonly string[] | null | undefined): string[] =>
  visibleTabsForGrants(grants).map((module) => module.route);

describe("dynamic role-based navigation", () => {
  it("uses real backend grant keys for route bindings", () => {
    expect(permissionForRoute("/pos")).toBe(PERMISSIONS.orders.create);
    expect(permissionForRoute("/kitchen")).toBe(PERMISSIONS.kitchen.view);
    expect(permissionForRoute("/orders/")).toBe(ROUTE_PERMISSIONS["/orders"]);
    expect(permissionForRoute("/pos?table=1")).toBe(ROUTE_PERMISSIONS["/pos"]);
    expect(permissionForRoute("/")).toBeNull();
  });

  it("gives a cashier POS and orders but no kitchen or inventory tabs", () => {
    const cashier = permissionsForRole("CASHIER");
    expect(routes(cashier)).toEqual(["/dashboard", "/pos", "/orders", "/customers", "/tables"]);
    expect(routes(cashier)).not.toContain("/kitchen");
    expect(routes(cashier)).not.toContain("/inventory");
    expect(overflowTabsForGrants(cashier).map((module) => module.route)).toEqual(["/menu"]);
    expect(canWith(cashier, ACTION_PERMISSIONS.createOrder)).toBe(true);
    expect(canWith(cashier, ACTION_PERMISSIONS.recordPayment)).toBe(true);
    expect(canWith(cashier, ACTION_PERMISSIONS.advanceKitchen)).toBe(false);
    expect(canWith(cashier, ACTION_PERMISSIONS.manageInventory)).toBe(false);
  });

  it("gives kitchen staff only the kitchen workflow and denies order creation", () => {
    const kitchen = permissionsForRole("KITCHEN_STAFF");
    expect(routes(kitchen)).toEqual(["/orders", "/kitchen"]);
    expect(canWith(kitchen, ACTION_PERMISSIONS.advanceKitchen)).toBe(true);
    expect(canWith(kitchen, ACTION_PERMISSIONS.createOrder)).toBe(false);
    expect(canWith(kitchen, ROUTE_PERMISSIONS["/pos"])).toBe(false);
  });

  it("caps visible tabs for a fully granted admin and keeps the rest routable", () => {
    const admin = permissionsForRole("SUPER_ADMIN");
    expect(routes(admin)).toHaveLength(MAX_VISIBLE_TABS);
    expect(routes(admin)).toEqual(["/dashboard", "/pos", "/orders", "/kitchen", "/inventory"]);
    expect(overflowTabsForGrants(admin).map((module) => module.route)).toEqual([
      "/customers",
      "/tables",
      "/menu",
      "/staff",
      "/settings",
    ]);
  });

  it("fails closed for unknown, empty, or null grant lists", () => {
    for (const grants of [null, undefined, [], ["not.a.permission"]] as const) {
      expect(modulesForGrants(grants)).toEqual([]);
      expect(visibleTabsForGrants(grants)).toEqual([]);
      expect(canWith(grants, PERMISSIONS.orders.view)).toBe(false);
    }
  });
});
