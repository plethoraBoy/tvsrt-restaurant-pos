import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { navigationSections } from "@/config/navigation";

// The dashboard keeps its ten stable card ids; the catalog-driven navigation
// registry supplies the matching destination, label, icon and permission.
const moduleCards = [
  ["pos", "posTerminal"],
  ["orders", "orderManagement"],
  ["kitchen", "kitchenDisplaySystem"],
  ["tables", "tableManagement"],
  ["menu", "menuEngineering"],
  ["inventory", "inventoryDashboard"],
  ["customers", "customerCrm"],
  ["reports", "salesReports"],
  ["branches", "branchOverview"],
  ["settings", "applicationSettings"],
] as const;

describe("post-login module cards", () => {
  it("uses real permission-gated navigation destinations without dead links", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/app/[locale]/(app)/page.tsx"),
      "utf8",
    );
    const entries = navigationSections.flatMap((section) => section.items);

    for (const [cardId, navId] of moduleCards) {
      const entry = entries.find((candidate) => candidate.id === navId);
      expect(entry, `missing navigation entry for ${cardId} (${navId})`).toBeTruthy();
      expect(entry?.to).toMatch(/^\//);
      expect(entry?.to).not.toContain("#");
      expect(entry?.permission).toBeTruthy();
      expect(source, `dashboard card ${cardId} changed`).toContain(`{ id: "${cardId}"`);
      // The card id is legacy; the lookup must use the catalog nav key.
      expect(source, `dashboard card ${cardId} must map to ${navId}`).toContain(
        `navId: "${navId}"`,
      );
    }

    expect(source).toContain("byId.get(definition.navId)");
    expect(source).not.toContain("byId.get(definition.id)");
    expect(source).toContain('import { navigationSections');
    expect(source).toContain("can(entry.permission)");
    expect(source).toContain("href={card.href}");
    expect(source).toContain('data-testid={`module-card-${card.id}`}');
    expect(source).not.toContain('href="#"');
  });

  it("keeps the existing analytics comparison content reachable", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/app/[locale]/(app)/page.tsx"),
      "utf8",
    );
    expect(source).toContain("comparisonItems");
    expect(source).toContain("reports.comparison.sales");
    expect(source).toContain("reports.comparison.orders");
    expect(source).toContain("reports.comparison.averageOrder");
  });
});
