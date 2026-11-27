import { describe, expect, it } from "vitest";
import { resolveRequestBranchId, visibleBranches } from "../src/lib/branchScope";

describe("branch scope", () => {
  it("uses the authenticated branch before a stale preference", () => {
    expect(resolveRequestBranchId("branch-a", "branch-b", "branch-c")).toBe("branch-a");
    expect(resolveRequestBranchId(null, "branch-b", "branch-c")).toBe("branch-b");
    expect(resolveRequestBranchId(undefined, null, "branch-c")).toBe("branch-c");
    expect(resolveRequestBranchId(null)).toBeUndefined();
  });

  it("hides other branches from branch-bound users", () => {
    const branches = [{ id: "branch-a" }, { id: "branch-b" }];
    expect(visibleBranches(branches, "branch-a").map((branch) => branch.id)).toEqual(["branch-a"]);
    expect(visibleBranches(branches, null).map((branch) => branch.id)).toEqual([
      "branch-a",
      "branch-b",
    ]);
  });
});
