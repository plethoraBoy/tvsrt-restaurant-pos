/**
 * Branch-scope helpers for the backend's branch-bound user rules.
 *
 * The authenticated user's branch is authoritative: a persisted preference or
 * a stale cached branch list must never let a branch-bound client address
 * another branch on writes, reports, or exports.
 */

export function resolveRequestBranchId(
  userBranchId: string | null | undefined,
  preferredBranchId?: string | null,
  fallbackBranchId?: string | null,
): string | undefined {
  if (typeof userBranchId === "string" && userBranchId) return userBranchId;
  if (typeof preferredBranchId === "string" && preferredBranchId) return preferredBranchId;
  if (typeof fallbackBranchId === "string" && fallbackBranchId) return fallbackBranchId;
  return undefined;
}

export function visibleBranches<T extends { id: string }>(
  branches: readonly T[] | null | undefined,
  userBranchId: string | null | undefined,
): readonly T[] {
  const all = branches ?? [];
  if (typeof userBranchId !== "string" || !userBranchId) return all;
  return all.filter((branch) => branch.id === userBranchId);
}
