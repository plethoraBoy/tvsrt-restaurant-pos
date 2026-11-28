import { PERMISSIONS, permissionsForRole } from "@restaurant-pos/shared";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildOpenShiftInput,
  buildCloseShiftInput,
  expectedTillMinor,
  fetchShifts,
  normalizeShift,
  putCloseShift,
  shiftVarianceMinor,
  type ShiftClient,
} from "@/features/shift/balance";
import { todayRange } from "@/features/reports/period";
import {
  canUseProductSection,
  canUseScreen,
  REFUND_PERMISSION,
  screensForGrants,
  SCREEN_PERMISSIONS,
  SHIFT_MANAGE_PERMISSION,
} from "@/features/settings/screenAccess";
import { canWith } from "@/lib/access";
import {
  buildRefundRequest,
  createRefundIdempotencyKey,
  decimalToMinor,
  minorToDecimalString,
  postRefund,
} from "@/lib/api/orders";
import {
  barPercent,
  buildReportPath,
  buildShiftSummary,
  mapDashboardReport,
  mapSalesReport,
} from "@/lib/api/reports";
import { API_ROUTES } from "@restaurant-pos/configuration";

const { posApiMock } = vi.hoisted(() => ({
  posApiMock: {
    get: vi.fn(async () => [] as unknown[]),
    post: vi.fn(async () => ({ id: "refund-1" })),
    request: vi.fn(async () => ({}) as unknown),
  },
}));

vi.mock("@/lib/api/client", () => ({
  posApi: posApiMock,
  posRequest: async (operation: () => Promise<unknown>) => operation(),
}));

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");

const dashboardPayload = {
  totalSales: 1250.5,
  totalOrders: 12,
  avgOrderValue: 104.21,
  pending: 3,
  completed: 8,
  cancelled: 1,
  lowStock: [{ id: "s1" }, { id: "s2" }],
  bestSellers: [
    { name: "Dosa", qty: 9 },
    { name: "Idli", qty: 4 },
  ],
};

const salesPayload = {
  totalSales: 1250.5,
  totalOrders: 12,
  avgOrderValue: 104.21,
  byDay: { "2026-11-26": 750.25, "2026-11-25": 500.25 },
  topItems: [
    { name: "Dosa", qty: 9, revenue: 900.5 },
    { name: "Idli", qty: 4, revenue: 350 },
  ],
  paymentBreakdown: { CASH: 700, CARD: 400.5, UPI: 150 },
};

describe("report mapping", () => {
  it("maps dashboard decimals to integer minor units and sorts best sellers", () => {
    const summary = mapDashboardReport(dashboardPayload);
    expect(summary.salesMinor).toBe(125_050);
    expect(summary.averageMinor).toBe(10_421);
    expect(summary.orders).toBe(12);
    expect(summary.lowStockCount).toBe(2);
    expect(summary.bestSellers.map((item) => item.name)).toEqual(["Dosa", "Idli"]);
  });

  it("maps sales days, top items and payment mix into minor units", () => {
    const summary = mapSalesReport(salesPayload);
    expect(summary.salesMinor).toBe(125_050);
    expect(summary.byDay.map((entry) => entry.day)).toEqual(["2026-11-25", "2026-11-26"]);
    expect(summary.byDay[1]?.valueMinor).toBe(75_025);
    expect(summary.topItems[0]).toMatchObject({ name: "Dosa", qty: 9, revenueMinor: 90_050 });
    expect(summary.payments.map((entry) => entry.method)).toEqual(["CASH", "CARD", "UPI"]);
    expect(summary.payments[1]?.valueMinor).toBe(40_050);
  });

  it("builds a shift summary from the two existing report endpoints", () => {
    const summary = buildShiftSummary(mapDashboardReport(dashboardPayload), mapSalesReport(salesPayload));
    expect(summary).toMatchObject({
      salesMinor: 125_050,
      orders: 12,
      completed: 8,
      pending: 3,
      cancelled: 1,
      cashMinor: 70_000,
      cardMinor: 40_050,
      upiMinor: 15_000,
      otherMinor: 0,
    });
  });

  it("uses the dashboard sales total when the sales report is empty", () => {
    const summary = buildShiftSummary(mapDashboardReport(dashboardPayload), mapSalesReport({}));
    expect(summary.salesMinor).toBe(125_050);
    expect(summary.cashMinor).toBe(0);
  });

  it("clamps dependency-free bar widths and builds filtered report paths", () => {
    expect(barPercent(50, 100)).toBe(50);
    expect(barPercent(200, 100)).toBe(100);
    expect(barPercent(0, 0)).toBe(4);
    expect(buildReportPath(API_ROUTES.reports.sales, { from: "2026-11-26T00:00:00.000Z", branchId: " b1 " })).toBe(
      "/reports/sales?from=2026-11-26T00%3A00%3A00.000Z&branchId=b1",
    );
  });

  it("uses local midnight boundaries for Today", () => {
    const range = todayRange(new Date(2026, 10, 26, 14, 30));
    expect(range.from).not.toBe(range.to);
    expect(new Date(range.from).getHours()).toBeLessThanOrEqual(0);
    expect(new Date(range.to).getHours()).toBeGreaterThanOrEqual(23);
  });
});

describe("refund request", () => {
  beforeEach(() => vi.clearAllMocks());

  it("converts minor units to the decimal amount string and reuses the key", () => {
    expect(minorToDecimalString(12_005)).toBe("120.05");
    expect(decimalToMinor("120.05")).toBe(12_005);
    expect(createRefundIdempotencyKey(() => "key-1")).toBe("key-1");

    const request = buildRefundRequest({
      orderId: " order-1 ",
      amountMinor: 12_005,
      reason: " Item returned ",
      idempotencyKey: " key-1 ",
    });
    expect(request.body).toEqual({ orderId: "order-1", amount: "120.05", reason: "Item returned" });
    expect(request.headers).toEqual({ "Idempotency-Key": "key-1" });
  });

  it("rejects invalid refund requests instead of calling the API", () => {
    expect(() => buildRefundRequest({ orderId: "", amountMinor: 100, reason: "why", idempotencyKey: "k" })).toThrow();
    expect(() => buildRefundRequest({ orderId: "o1", amountMinor: 0, reason: "why", idempotencyKey: "k" })).toThrow();
    expect(() => buildRefundRequest({ orderId: "o1", amountMinor: 100, reason: " ", idempotencyKey: "k" })).toThrow();
    expect(() => buildRefundRequest({ orderId: "o1", amountMinor: 100, reason: "why", idempotencyKey: "" })).toThrow();
  });

  it("posts to /payments/refund with the payments.refund permission boundary", async () => {
    await postRefund({
      orderId: "order-1",
      amountMinor: 5_000,
      reason: "Duplicate charge",
      idempotencyKey: "refund-key",
    });
    expect(posApiMock.post).toHaveBeenCalledWith(
      "/payments/refund",
      { orderId: "order-1", amount: "50.00", reason: "Duplicate charge" },
      { headers: { "Idempotency-Key": "refund-key" } },
    );
    expect(REFUND_PERMISSION).toBe(PERMISSIONS.payments.refund);
  });

  it("denies refunds to roles without the grant", () => {
    expect(canWith(permissionsForRole("CASHIER"), REFUND_PERMISSION)).toBe(false);
    expect(canWith(permissionsForRole("BRANCH_MANAGER"), REFUND_PERMISSION)).toBe(true);
    expect(canWith(null, REFUND_PERMISSION)).toBe(false);
  });
});

describe("shift balance", () => {
  it("normalizes decimal cash values into minor units", () => {
    const shift = normalizeShift({
      id: "shift-1",
      userId: "user-1",
      branchId: "branch-1",
      startTime: "2026-11-26T09:00:00.000Z",
      endTime: null,
      openingCash: "100.00",
      closingCash: null,
      status: "open",
    });
    expect(shift).toMatchObject({ id: "shift-1", openingCashMinor: 10_000, closingCashMinor: null, status: "OPEN" });
    expect(normalizeShift({ userId: "no-id" })).toBeNull();
  });

  it("computes expected till and signed variance in minor units", () => {
    const shift = normalizeShift({ id: "s1", openingCashMinor: 10_000, closingCash: "178.50", status: "CLOSED" })!;
    expect(expectedTillMinor(10_000, 7_500)).toBe(17_500);
    expect(shiftVarianceMinor(shift, 7_500)).toBe(350);
    expect(shiftVarianceMinor(shift, 8_000)).toBe(-150);
    expect(shiftVarianceMinor({ ...shift, closingCashMinor: null }, 7_500)).toBeNull();
  });

  it("builds open/close payloads with decimal strings only at the boundary", () => {
    expect(buildOpenShiftInput(15_050, "2026-11-26T09:00:00.000Z")).toEqual({
      startTime: "2026-11-26T09:00:00.000Z",
      openingCash: "150.50",
      status: "OPEN",
    });
    expect(buildCloseShiftInput(17_850, "2026-11-26T17:00:00.000Z")).toEqual({
      endTime: "2026-11-26T17:00:00.000Z",
      closingCash: "178.50",
      status: "CLOSED",
    });
  });

  it("uses GET /users/shifts and PUT /users/shifts/:id", async () => {
    posApiMock.get.mockResolvedValueOnce([{ id: "s1", openingCash: "100" }]);
    const client = posApiMock as unknown as ShiftClient;
    const shifts = await fetchShifts(client);
    expect(shifts[0]?.openingCashMinor).toBe(10_000);
    expect(posApiMock.get).toHaveBeenCalledWith("/users/shifts", { signal: undefined });

    posApiMock.request.mockResolvedValueOnce({ id: "s1", closingCash: "120", status: "CLOSED" });
    await putCloseShift(client, "s1/2", 12_000, "2026-11-26T18:00:00.000Z");
    expect(posApiMock.request).toHaveBeenCalledWith("/users/shifts/s1%2F2", {
      method: "PUT",
      body: { endTime: "2026-11-26T18:00:00.000Z", closingCash: "120.00", status: "CLOSED" },
    });
  });

  it("binds shift actions to staff.manage", () => {
    expect(SHIFT_MANAGE_PERMISSION).toBe(PERMISSIONS.staff.manage);
    expect(canWith(permissionsForRole("CASHIER"), SHIFT_MANAGE_PERMISSION)).toBe(false);
    expect(canWith(permissionsForRole("BRANCH_MANAGER"), SHIFT_MANAGE_PERMISSION)).toBe(true);
  });
});

describe("new screen role gating", () => {
  it("uses backend permission keys for every new screen", () => {
    expect(SCREEN_PERMISSIONS).toMatchObject({
      sell: PERMISSIONS.orders.create,
      orders: PERMISSIONS.orders.view,
      products: PERMISSIONS.menu.view,
      reports: PERMISSIONS.reports.view,
      shift: PERMISSIONS.staff.view,
      settings: PERMISSIONS.settings.view,
    });
    expect(screensForGrants(null)).toEqual([]);
    expect(screensForGrants(["not.a.permission"])).toEqual([]);
  });

  it("gives a cashier Sell, Orders, Products and Reports but no Shift or Settings", () => {
    const cashier = permissionsForRole("CASHIER");
    expect(canUseScreen(cashier, "sell")).toBe(true);
    expect(canUseScreen(cashier, "orders")).toBe(true);
    expect(canUseScreen(cashier, "products")).toBe(true);
    expect(canUseScreen(cashier, "reports")).toBe(true);
    expect(canUseScreen(cashier, "shift")).toBe(false);
    expect(canUseScreen(cashier, "settings")).toBe(false);
    expect(canUseProductSection(cashier, "lookup")).toBe(true);
    expect(canUseProductSection(cashier, "stock")).toBe(false);
  });

  it("gives stock-only grants stock access without menu lookup, and admins everything", () => {
    const inventory = permissionsForRole("INVENTORY_MANAGER");
    expect(canUseProductSection(inventory, "stock")).toBe(true);
    // A role with only inventory.view still sees stock but no SKU lookup.
    expect(canUseProductSection(["inventory.view"], "stock")).toBe(true);
    expect(canUseProductSection(["inventory.view"], "lookup")).toBe(false);
    const admin = permissionsForRole("SUPER_ADMIN");
    expect(screensForGrants(admin)).toEqual([
      "home",
      "cart",
      "profile",
      "dashboard",
      "sell",
      "orders",
      "products",
      "tables",
      "kitchen",
      "customers",
      "inventory",
      "reports",
      "shift",
      "settings",
    ]);
  });

  it("hides the shift screen from kitchen staff", () => {
    const kitchen = permissionsForRole("KITCHEN_STAFF");
    expect(canUseScreen(kitchen, "orders")).toBe(true);
    expect(canUseScreen(kitchen, "shift")).toBe(false);
  });
});

describe("new screen wiring", () => {
  it("wires the five-item footer and renders routes through the navigator outlet", () => {
    const layout = read("src/app/(app)/_layout.tsx");
    for (const route of ["/dashboard", "/tables", "/products", "/profile", "/settings"]) {
      expect(layout).toContain(`route: "${route}"`);
    }
    for (const route of [
      "pos",
      "cart",
      "orders",
      "kitchen",
      "customers",
      "inventory",
      "reports",
      "shift",
      "checkout",
    ]) {
      expect(read(`src/app/(app)/${route}.tsx`)).toContain("export default function");
    }
    expect(layout).toContain("usePathname()");
    expect(layout).toContain("router.navigate(next.route as never)");
    expect(layout).toContain("canUseScreen(permissions, tab.key)");
    // PIN login grants live in the new session store, not the legacy provider.
    expect(layout).toContain("state.user?.permissions ?? null");
    expect(layout).toContain("sessionPermissions ?? legacyPermissions");
    expect(layout).toContain("<AppFooterNav");
    expect(read("src/components/design-system/AppShell.tsx")).toContain('label = "Main navigation"');
    expect(layout).toContain("<Slot />");
    expect(layout).toContain("tab.translationKey ? t(tab.translationKey) : tab.label");
  });

  it("renders each route from its feature and uses the design-system primitives", () => {
    const routes: Record<string, string> = {
      orders: "OrdersScreenContent",
      products: "ProductsScreenContent",
      reports: "ReportsScreenContent",
      shift: "ShiftScreenContent",
      settings: "SettingsScreenContent",
    };
    for (const [route, component] of Object.entries(routes)) {
      const screen = read(`src/app/(app)/${route}.tsx`);
      expect(screen).toContain(component);
    }
    expect(read("src/features/orders/OrdersScreenContent.tsx")).toContain("<FlashList");
    expect(read("src/features/products/ProductsScreenContent.tsx")).toContain("findVariantBySku");
    expect(read("src/features/reports/ReportsScreenContent.tsx")).toContain("<SimpleBarChart");
    expect(read("src/features/shift/ShiftScreenContent.tsx")).toContain("shiftVarianceMinor");
    const settings = read("src/features/settings/SettingsScreenContent.tsx");
    expect(settings).toContain("DESKTOP_PRINTER");
    expect(settings).toContain("useServerProbe");
    expect(settings).toContain("Sign out");
  });

  it("shows cash amounts without developer minor-unit notes", () => {
    expect(read("src/features/shift/ShiftScreenContent.tsx")).not.toContain("} minor units");
  });
});
