import { hasDecimalValue, toDecimalNumber } from "@/lib/inventory/decimal";
import type { PurchaseOrderRecord, SupplierRecord } from "@/lib/inventory/types";

export interface SupplierPerformanceSummary {
  supplierId: string;
  supplierName: string | undefined;
  orderCount: number;
  lineCount: number;
  totalValue: number | undefined;
}

export function summarizeSupplierPerformance(
  orders: readonly PurchaseOrderRecord[],
  suppliers: readonly SupplierRecord[] = [],
): SupplierPerformanceSummary[] {
  const names = new Map<string, string>();
  for (const supplier of suppliers) {
    if (supplier.name) names.set(supplier.id, supplier.name);
  }

  const summaries = new Map<string, SupplierPerformanceSummary>();

  for (const order of orders) {
    const supplierId = order.supplier?.id ?? order.supplierId;
    if (!supplierId) continue;

    let summary = summaries.get(supplierId);
    if (!summary) {
      const nameFromOrder = order.supplier?.name?.trim();
      summary = {
        supplierId,
        supplierName: nameFromOrder || names.get(supplierId) || undefined,
        orderCount: 0,
        lineCount: 0,
        totalValue: undefined,
      };
      summaries.set(supplierId, summary);
    }

    summary.orderCount += 1;

    const items = order.items ?? [];
    summary.lineCount += items.length;

    let orderValue: number | undefined;
    if (hasDecimalValue(order.total)) {
      orderValue = toDecimalNumber(order.total);
    } else {
      let lineValue = 0;
      let hasLineValue = false;
      for (const item of items) {
        if (hasDecimalValue(item.quantity) && hasDecimalValue(item.unitCost)) {
          lineValue += toDecimalNumber(item.quantity) * toDecimalNumber(item.unitCost);
          hasLineValue = true;
        }
      }
      if (hasLineValue) orderValue = lineValue;
    }

    if (orderValue !== undefined) {
      summary.totalValue = (summary.totalValue ?? 0) + orderValue;
    }
  }

  return [...summaries.values()].sort(
    (a, b) =>
      b.orderCount - a.orderCount ||
      b.lineCount - a.lineCount ||
      (a.supplierName ?? "").localeCompare(b.supplierName ?? ""),
  );
}
