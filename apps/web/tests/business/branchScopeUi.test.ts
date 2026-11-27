import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function sourceFor(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), "src", relativePath), "utf8");
}

describe("branch-bound UI scoping", () => {
  it("locks report filters to the authenticated branch for branch-bound accounts", () => {
    const source = sourceFor("app/[locale]/(app)/reports/page.tsx");

    expect(source).toContain('import { normalizeRoleName } from "@restaurant-pos/shared"');
    expect(source).toContain('const canOverrideBranch = isSuperAdmin || normalizedRole === "RESTAURANT_OWNER"');
    expect(source).toContain("const branchLocked = Boolean(userBranchId) && !canOverrideBranch");
    expect(source).toContain("disabled={branchLocked}");
    expect(source).toContain("if (branchLocked) return;");
    expect(source).toContain('const effectiveBranchId = branchLocked ? userBranchId ?? "" : filters.branchId');
    expect(source).toContain("const effectiveFilters = useMemo<ReportFilterState>");
    expect(source).toContain("buildReportQuery(effectiveFilters)");
    expect(source).toContain("buildReportExportRequest(type, format, effectiveFilters)");
    expect(source).toContain("value={effectiveBranchId}");
    expect(source).not.toContain("setFilters((current) => ({ ...current, branchId: userBranchId }))");
  });

  it("locks dashboard analytics filters to the same backend-equivalent scope", () => {
    const source = sourceFor("app/[locale]/(app)/page.tsx");

    expect(source).toContain("normalizedRole !== \"RESTAURANT_OWNER\"");
    expect(source).toContain("disabled={branchLocked}");
    expect(source).toContain("if (branchLocked) return;");
    expect(source).toContain('const effectiveBranchId = branchLocked ? userBranchId ?? "" : filters.branchId');
    expect(source).toContain("buildReportQuery(effectiveFilters)");
    expect(source).toContain("params: { branchId: effectiveBranchId || undefined }");
    expect(source).toContain("value={effectiveBranchId}");
    expect(source).not.toContain("setFilters((current) => ({ ...current, branchId: userBranchId }))");
  });

  it("surfaces backend validation failures instead of a generic mutation error", () => {
    const source = sourceFor("app/[locale]/(app)/tables/page.tsx");

    expect(source).toContain('import { useApiErrorMessage } from "@/hooks/useApiErrorMessage"');
    expect(source).toContain("setError(apiError(mutationError))");
    expect(source).toContain("onError: onMutationError");
  });
});
