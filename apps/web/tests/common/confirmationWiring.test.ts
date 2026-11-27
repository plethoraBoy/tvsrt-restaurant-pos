import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webSrc = resolve(process.cwd(), "src");

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function sourceFor(relativePath: string): string {
  return readFileSync(resolve(webSrc, relativePath), "utf8");
}

describe("destructive action confirmation wiring", () => {
  it("never relies on window.confirm", () => {
    for (const file of sourceFiles(webSrc)) {
      expect(readFileSync(file, "utf8"), file).not.toContain("window.confirm");
    }
  });

  it("routes persisted deletes through the shared confirmation dialog", () => {
    const formPages = [
      "app/[locale]/(app)/admin/page.tsx",
      "app/[locale]/(app)/branches/page.tsx",
      "app/[locale]/(app)/menu/page.tsx",
      "app/[locale]/(app)/reservations/page.tsx",
      "app/[locale]/(app)/staff/page.tsx",
      "components/tables/FloorEditor.tsx",
      "components/advanced/DraftsPanel.tsx",
      "components/advanced/RecipesPanel.tsx",
      "components/menu/BranchPriceEditor.tsx",
      "components/menu/ScheduleEditor.tsx",
      "components/menu/VariantAddonEditor.tsx",
      "components/pos/CartPanel.tsx",
      "components/pos/HeldDraftsPanel.tsx",
      "components/pos/PosCartPanel.tsx",
    ];

    for (const path of formPages) {
      const source = sourceFor(path);
      expect(source, path).toMatch(/ConfirmationDialog|ConfirmDeleteButton/);
    }
  });

  it("confirms financial refunds before calling the mutation", () => {
    const source = sourceFor("app/[locale]/(app)/refunds/page.tsx");
    expect(source).toContain("ConfirmationDialog");
    expect(source).toContain("setPendingRefund({ payload: result.payload, idempotencyKey: createUuid() })");
    expect(source).toContain("refund.mutateAsync(pendingRefund)");
    expect(source).toContain('level="critical"');
  });
});
