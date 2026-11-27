import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ENTERPRISE_NAV_ITEMS,
  ENTERPRISE_NAV_KEYS,
  ENTERPRISE_SECTIONS,
} from "@restaurant-pos/shared";
import {
  allNavEntries,
  buildBreadcrumbTrail,
  DUPLICATE_NAV_KEYS,
  findNavEntryForPath,
  isNavItemActive,
  matchesNavSearch,
  mobilePrimaryNavIds,
  navigationSections,
  navTarget,
} from "@/config/navigation";

// Vitest runs with pos-web as its working directory.
const localeFile = (locale: string) =>
  resolve(process.cwd(), "..", "restaurant-pos", "packages", "shared", "src", "locales", `${locale}.json`);

const en = JSON.parse(readFileSync(localeFile("en"), "utf8")) as Record<string, unknown>;
const ta = JSON.parse(readFileSync(localeFile("ta"), "utf8")) as Record<string, unknown>;

function lookup(catalog: Record<string, unknown>, key: string): unknown {
  return key.split(".").reduce<unknown>((value, part) => {
    if (!value || typeof value !== "object") return undefined;
    return (value as Record<string, unknown>)[part];
  }, catalog);
}

const catalogByKey = new Map(ENTERPRISE_NAV_ITEMS.map((item) => [item.key, item]));
/** The catalog stays frozen for API parity; nav surfaces dedupe by destination. */
const catalogNavItems = ENTERPRISE_NAV_ITEMS.filter((item) => !DUPLICATE_NAV_KEYS.has(item.key));

describe("central navigation configuration", () => {
  const entries = allNavEntries();

  it("uses the 13 catalog sections in order with their exact titles", () => {
    expect(navigationSections.map((section) => section.id)).toEqual([
      "overview",
      "service",
      "kitchen",
      "inventory",
      "finance",
      "customers",
      "workforce",
      "business",
      "reports",
      "audit",
      "automation",
      "integrations",
      "system",
    ]);
    expect(navigationSections.map((section) => section.labelKey)).toEqual(
      ENTERPRISE_SECTIONS.map((section) => section.labelKey),
    );
    expect(navigationSections.map((section) => lookup(en, section.labelKey))).toEqual(
      ENTERPRISE_SECTIONS.map((section) => section.label),
    );
    expect(navigationSections.map((section) => section.items.length)).toEqual(
      ENTERPRISE_SECTIONS.map(
        (section) => catalogNavItems.filter((item) => item.section === section.id).length,
      ),
    );
  });

  it("creates exactly one entry per navigable catalog item with unique ids and label keys", () => {
    expect(entries).toHaveLength(catalogNavItems.length);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
    expect(new Set(entries.map((entry) => entry.labelKey)).size).toBe(entries.length);
    expect(new Set(entries.map((entry) => navTarget(entry.to ?? `action:${entry.id}`).to)).size)
      .toBe(entries.length);

    for (const item of catalogNavItems) {
      const matches = entries.filter((entry) => entry.id === item.key);
      expect(matches, item.key).toHaveLength(1);
      expect(matches[0].labelKey).toBe(item.labelKey);
      expect(matches[0].labelKey).toBe(`nav.${item.key}`);
      expect(matches[0].permission).toBe(item.permission || undefined);
      if (item.surface === "action") {
        expect(matches[0].to).toBeUndefined();
        expect(matches[0].action).toBe("notifications");
      } else {
        expect(matches[0].to).toBe(item.route);
        expect(matches[0].action).toBeUndefined();
      }
      expect(matches[0].icon, `${item.key}: icon`).toBeTruthy();
      expect((matches[0].keywords ?? []).length).toBeGreaterThan(0);
    }
    expect(entries.map((entry) => entry.id)).toEqual(
      catalogNavItems.filter((item) => ENTERPRISE_NAV_KEYS.includes(item.key)).map((item) => item.key),
    );
  });

  it("keeps one canonical entry per destination", () => {
    const canonical = [
      ["organizationSettings", "businessSettings"],
      ["batchManagement", "expiryTracking"],
      ["backgroundJobs", "executionHistory"],
      ["emailSms", "whatsapp"],
      ["approvalWorkflows", "approvalCenter"],
    ] as const;
    for (const [kept, removed] of canonical) {
      expect(DUPLICATE_NAV_KEYS.has(removed), removed).toBe(true);
      expect(DUPLICATE_NAV_KEYS.has(kept), kept).toBe(false);
      expect(entries.some((entry) => entry.id === kept), kept).toBe(true);
      expect(entries.some((entry) => entry.id === removed), removed).toBe(false);
      expect(
        entries.filter((entry) => entry.to === catalogByKey.get(kept)?.route),
        kept,
      ).toHaveLength(1);
    }
  });

  it("has translated labels for every entry and group in both locales", () => {
    for (const item of ENTERPRISE_NAV_ITEMS) {
      expect(typeof lookup(en, item.labelKey), `en:${item.labelKey}`).toBe("string");
      expect(typeof lookup(ta, item.labelKey), `ta:${item.labelKey}`).toBe("string");
      expect(lookup(en, item.labelKey)).toBe(item.label);
      expect((lookup(ta, item.labelKey) as string).length).toBeGreaterThan(0);
    }
    for (const section of ENTERPRISE_SECTIONS) {
      expect(typeof lookup(en, section.labelKey), `en:${section.labelKey}`).toBe("string");
      expect(typeof lookup(ta, section.labelKey), `ta:${section.labelKey}`).toBe("string");
    }
    expect(lookup(en, "nav.themeBuilder")).toBe("Theme Builder");
    expect(lookup(ta, "nav.themeBuilder")).toBeTypeOf("string");
  });

  it("maps every destination to a catalog route and a catalog hash", () => {
    const implementedRoutes = new Set(
      ENTERPRISE_NAV_ITEMS.filter((item) => item.surface !== "action").map((item) => item.route),
    );
    const validHashes = new Set(
      ENTERPRISE_NAV_ITEMS.filter((item) => item.route.includes("#")).map(
        (item) => navTarget(item.route).hash,
      ),
    );
    expect(implementedRoutes.has("/pos")).toBe(true);
    expect(validHashes.has("approvals")).toBe(true);

    for (const entry of entries) {
      if (!entry.to) continue;
      const target = navTarget(entry.to);
      expect(implementedRoutes.has(target.path), target.path).toBe(true);
      if (target.hash) expect(validHashes.has(target.hash), target.hash).toBe(true);
    }
  });

  it("keeps quick actions limited to pinned hashless catalog routes", () => {
    const quick = entries.filter((entry) => entry.quickAction);
    expect(quick.length).toBeGreaterThan(0);
    expect(quick.length).toBeLessThan(20);
    for (const entry of quick) {
      expect(entry.to).toBeTruthy();
      expect(navTarget(entry.to ?? "").hash).toBe("");
    }
    expect(entries.find((entry) => entry.id === "alertsNotifications")?.quickAction).toBeUndefined();
  });

  it("exposes exactly one theme designer entry", () => {
    const themeEntries = entries.filter(
      (entry) => entry.id.includes("theme") || (entry.to ?? "").includes("theme"),
    );
    expect(themeEntries).toHaveLength(1);
    expect(themeEntries[0].id).toBe("themeAppearance");
    expect(themeEntries[0].to).toBe("/theme-designer");
    expect(themeEntries[0].labelKey).toBe("nav.themeAppearance");
  });

  it("matches only the correct hash target", () => {
    const pending = entries.find((entry) => entry.id === "pendingOrders");
    const orders = entries.find((entry) => entry.id === "orderManagement");
    expect(pending && isNavItemActive(pending, "/orders", "PENDING")).toBe(true);
    expect(pending && isNavItemActive(pending, "/orders", "")).toBe(false);
    expect(orders && isNavItemActive(orders, "/orders", "")).toBe(true);
    expect(orders && isNavItemActive(orders, "/orders", "PENDING")).toBe(false);
  });

  it("resolves a route to its guarded permission", () => {
    const permissionForRoute = (route: string) =>
      ENTERPRISE_NAV_ITEMS.find((item) => item.route === route)?.permission;

    for (const route of [
      "/pos",
      "/reservations",
      "/discounts",
      "/taxes",
      "/theme-designer",
      "/admin/backend",
    ]) {
      expect(findNavEntryForPath(route)?.permission, route).toBe(permissionForRoute(route));
    }
    expect(findNavEntryForPath("/theme-builder")).toBeUndefined();
    expect(findNavEntryForPath("/some/custom/path")).toBeUndefined();
  });

  it("registers automation and integrations with exact catalog routes and permissions", () => {
    const automationAndIntegrations = catalogNavItems.filter(
      (item) =>
        item.section === "automationWorkflows" || item.section === "integrationsConnectivity",
    );
    for (const item of automationAndIntegrations) {
      const entry = entries.find((candidate) => candidate.id === item.key);
      expect(entry, item.key).toBeDefined();
      expect(entry?.to).toBe(item.route);
      expect(entry?.permission).toBe(item.permission);
      expect(entry?.labelKey).toBe(`nav.${item.key}`);
    }

    const exactExpectations = [
      ["workflowDashboard", "/automation", "automation.view"],
      ["workflowBuilder", "/automation#builder", "automation.view"],
      ["approvalWorkflows", "/automation#approvals", "approvals.manage"],
      ["scheduledTasks", "/automation#scheduled-tasks", "automation.view"],
      ["automationRules", "/automation#rules", "automation.view"],
      ["eventTriggers", "/automation#triggers", "automation.view"],
      ["backgroundJobs", "/automation#execution-history", "automation.view"],
      ["failedJobRecovery", "/automation#failed-jobs", "automation.view"],
      ["integrationDashboard", "/integrations", "integrations.view"],
      ["paymentGateways", "/integrations#payment-gateways", "integrations.view"],
      ["emailSms", "/integrations#messaging", "integrations.view"],
      ["integrationLogs", "/integrations#logs", "integrations.view"],
    ] as const;

    for (const [id, to, permission] of exactExpectations) {
      const entry = catalogByKey.get(id);
      expect(entry, id).toBeDefined();
      expect(entry?.route).toBe(to);
      expect(entry?.permission).toBe(permission);
      expect(entries.find((candidate) => candidate.id === id)?.to).toBe(to);
    }

    const workflowDashboard = entries.find((entry) => entry.id === "workflowDashboard");
    const approvalWorkflows = entries.find((entry) => entry.id === "approvalWorkflows");
    expect(workflowDashboard && isNavItemActive(workflowDashboard, "/automation", "")).toBe(true);
    expect(approvalWorkflows && isNavItemActive(approvalWorkflows, "/automation", "approvals")).toBe(
      true,
    );
    expect(approvalWorkflows && isNavItemActive(approvalWorkflows, "/automation", "")).toBe(false);
    expect(findNavEntryForPath("/automation")?.permission).toBe("automation.view");
    expect(findNavEntryForPath("/automation/nested")?.permission).toBe("automation.view");
    expect(findNavEntryForPath("/integrations")?.permission).toBe("integrations.view");
    expect(findNavEntryForPath("/integrations/nested")?.permission).toBe("integrations.view");
  });

  it("searches translated labels, sections and keywords", () => {
    const gst = entries.find((entry) => entry.id === "taxGstManagement");
    const label = lookup(en, "nav.taxGstManagement") as string;
    expect(gst && matchesNavSearch(gst, label, "FINANCE & ACCOUNTING", "gst")).toBe(true);
    expect(gst && matchesNavSearch(gst, label, "FINANCE & ACCOUNTING", "invoices")).toBe(false);
  });

  it("pins real catalog keys to the mobile bottom bar", () => {
    expect(mobilePrimaryNavIds).toEqual([
      "executiveDashboard",
      "posTerminal",
      "orderManagement",
      "kitchenDisplaySystem",
    ]);
    // Every pin must resolve to a permission-filterable entry with a real route.
    for (const id of mobilePrimaryNavIds) {
      const entry = entries.find((candidate) => candidate.id === id);
      expect(entry, id).toBeDefined();
      expect(entry?.to).toMatch(/^\//);
      expect(entry?.permission).toBeTruthy();
    }
  });

  it("builds one route-derived breadcrumb trail for base, hash and unknown routes", () => {
    const base = buildBreadcrumbTrail("/orders", "");
    expect(base.at(-1)?.labelKey).toBe("nav.orderManagement");
    expect(base.some((crumb) => crumb.href === "/orders")).toBe(false);

    const deep = buildBreadcrumbTrail("/orders", "PENDING");
    expect(deep.at(-1)?.labelKey).toBe("nav.pendingOrders");
    expect(deep.some((crumb) => crumb.href === "/orders")).toBe(true);
    expect(deep.some((crumb) => crumb.labelKey === "nav.dashboard")).toBe(false);

    const admin = buildBreadcrumbTrail("/admin/mobile", "");
    expect(admin.at(-1)?.labelKey).toBe("nav.mobileAppManagement");

    const enterprise = buildBreadcrumbTrail("/enterprise/branch-dashboard", "");
    expect(enterprise.at(-1)?.labelKey).toBe("nav.branchDashboard");

    const unknown = buildBreadcrumbTrail("/some/custom/path", "");
    expect(unknown.at(-1)?.label).toBe("Path");
    expect(unknown.some((crumb) => crumb.labelKey === "app.shell.home")).toBe(true);
  });
});
