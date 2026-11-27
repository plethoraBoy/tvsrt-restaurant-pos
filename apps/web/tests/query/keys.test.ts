import { describe, expect, it } from "vitest";
import { queryKeys, queryOptionsFor, queryPolicy } from "../../src/lib/query/keys";

describe("query key factories", () => {
  it("produces stable, hierarchical keys", () => {
    expect(queryKeys.orders.detail("o1")).toEqual(["orders", "detail", "o1"]);
    expect(queryKeys.orders.list({ branchId: "b1", status: "PENDING" })).toEqual([
      "orders",
      { branchId: "b1", status: "PENDING" },
    ]);
    expect(queryKeys.tables.byTables(["t1", "t2"])).toEqual(["tables", "orders", ["t1", "t2"]]);
  });

  it("normalizes absent filters without changing identity", () => {
    expect(queryKeys.orders.list()).toEqual(queryKeys.orders.list({}));
    expect(queryKeys.menu.categories()).toEqual(["menu", "categories"]);
  });

  it("shares a menu prefix so one invalidation refreshes every menu query", () => {
    expect(queryKeys.menu.items()[0]).toBe("menu");
    expect(queryKeys.menu.item("i1")[0]).toBe("menu");
    expect(queryKeys.menu.all()).toEqual(["menu"]);
  });

  it("shares a reports prefix so one invalidation refreshes every report query", () => {
    expect(queryKeys.reports.dashboard()[0]).toBe("reports");
    expect(queryKeys.reports.sales()[0]).toBe("reports");
    expect(queryKeys.reports.pagedSales()[0]).toBe("reports");
    expect(queryKeys.reports.analytics()[0]).toBe("reports");
  });

  it("shares settings and payments prefixes", () => {
    expect(queryKeys.settings.business()[0]).toBe("settings");
    expect(queryKeys.payments.discounts()[0]).toBe("payments");
    expect(queryKeys.payments.taxConfigs()[0]).toBe("payments");
  });

  it("exposes per-resource options", () => {
    expect(queryOptionsFor("menu").staleTime).toBe(queryPolicy.menu.staleTime);
    expect(queryOptionsFor("menu").refetchOnWindowFocus).toBe(false);
  });

  it("shares a tables prefix so one invalidation refreshes every table query", () => {
    expect(queryKeys.tables.floors("b1")[0]).toBe("tables");
    expect(queryKeys.tables.mergeGroups("f1")[0]).toBe("tables");
    expect(queryKeys.tables.splits("o1")[0]).toBe("tables");
  });

  it("shares an inventory prefix so one invalidation refreshes every inventory query", () => {
    expect(queryKeys.inventory.ingredients()[0]).toBe("inventory");
    expect(queryKeys.inventory.stock("b1")[0]).toBe("inventory");
    expect(queryKeys.inventory.batches()[0]).toBe("inventory");
    expect(queryKeys.inventory.expiringBatches()[0]).toBe("inventory");
    expect(queryKeys.inventory.purchaseOrders()[0]).toBe("inventory");
    expect(queryKeys.inventory.waste()[0]).toBe("inventory");
  });

  it("shares an orders prefix so one invalidation refreshes every order query", () => {
    expect(queryKeys.orders.detail("o1")[0]).toBe("orders");
    expect(queryKeys.orders.forInvoices()[0]).toBe("orders");
    expect(queryKeys.orders.forRefunds()[0]).toBe("orders");
    expect(queryKeys.orders.refundHistory()[0]).toBe("orders");
    expect(queryKeys.orders.search("x")[0]).toBe("orders");
  });

  it("shares a customers prefix so one invalidation refreshes every customer query", () => {
    expect(queryKeys.customers.list("ann")[0]).toBe("customers");
    expect(queryKeys.customers.detail("c1")[0]).toBe("customers");
    expect(queryKeys.customers.search("ann")[0]).toBe("customers");
  });

  it("defines a policy for every domain", () => {
    for (const domain of Object.keys(queryKeys) as Array<keyof typeof queryKeys>) {
      const resource = queryPolicy[domain];
      expect(resource, domain).toBeDefined();
      expect(resource.staleTime).toBeGreaterThan(0);
      expect(typeof resource.refetchOnWindowFocus).toBe("boolean");
    }
  });
});
