import type { MergeGroup, OrderSummary } from "./types";

export function groupForTable(groups: readonly MergeGroup[], tableId: string): MergeGroup | undefined {
  return groups.find((group) => group.tableIds.includes(tableId));
}

export function tableIdsForOrderLookup(groups: readonly MergeGroup[], tableId: string): string[] {
  const group = groupForTable(groups, tableId);
  return group ? [...group.tableIds] : [tableId];
}

export function ordersForTable(
  orders: readonly OrderSummary[],
  groups: readonly MergeGroup[],
  tableId: string
): OrderSummary[] {
  const tableIds = new Set(tableIdsForOrderLookup(groups, tableId));
  return orders.filter((order) => (order.tableId ? tableIds.has(order.tableId) : false));
}

export function isMergedGuest(groups: readonly MergeGroup[], tableId: string): boolean {
  const group = groupForTable(groups, tableId);
  return !!group && group.primaryTableId !== tableId;
}
