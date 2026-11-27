"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import { useMoney } from "@/lib/format";
import {
  summarizeSupplierPerformance,
  type SupplierPerformanceSummary as SupplierSummaryRow,
} from "@/lib/inventory/supplierSummary";
import type { PurchaseOrderRecord, SupplierRecord } from "@/lib/inventory/types";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";

interface SupplierPerformanceSummaryProps {
  orders: readonly PurchaseOrderRecord[];
  suppliers: readonly SupplierRecord[];
  loading?: boolean;
  error?: boolean;
}

export default function SupplierPerformanceSummary({
  orders,
  suppliers,
  loading = false,
  error = false,
}: SupplierPerformanceSummaryProps) {
  const t = useTranslations();
  const money = useMoney();
  const summaries = useMemo(
    () => summarizeSupplierPerformance(orders, suppliers),
    [orders, suppliers],
  );

  if (loading) return <LoadingState label={t("common.states.loading")} />;
  if (error) return <ErrorState label={t("common.states.error")} />;

  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="section-title">{t("inventory.supplierPerformance.title")}</h2>
      </div>
      <div className="panel-body">
        {summaries.length === 0 ? (
          <EmptyState label={t("common.states.empty")} />
        ) : (
          <DataTable<SupplierSummaryRow>
            data={summaries}
            columns={
              [
                {
                  id: "supplier",
                  header: t("inventory.supplierPerformance.supplier"),
                  cell: (summary) => (
                    <span className="font-medium">
                      {summary.supplierName ?? t("inventory.supplierPerformance.unknownSupplier")}
                    </span>
                  ),
                  value: (summary) => summary.supplierName ?? "",
                  sortable: true,
                },
                {
                  id: "orders",
                  header: t("inventory.supplierPerformance.orders"),
                  cell: (summary) => <span className="tabular-nums">{summary.orderCount}</span>,
                  value: (summary) => summary.orderCount,
                  sortable: true,
                  align: "right",
                },
                {
                  id: "lines",
                  header: t("inventory.supplierPerformance.lines"),
                  cell: (summary) => <span className="tabular-nums">{summary.lineCount}</span>,
                  value: (summary) => summary.lineCount,
                  sortable: true,
                  align: "right",
                },
                {
                  id: "totalValue",
                  header: t("inventory.supplierPerformance.totalValue"),
                  cell: (summary) => (
                    <span className="tabular-nums">
                      {summary.totalValue === undefined
                        ? t("inventory.supplierPerformance.valueUnavailable")
                        : money(summary.totalValue)}
                    </span>
                  ),
                  value: (summary) => summary.totalValue ?? -1,
                  sortable: true,
                  align: "right",
                },
              ] satisfies DataTableColumn<SupplierSummaryRow>[]
            }
            getRowId={(summary) => summary.supplierId}
            ariaLabel={t("inventory.supplierPerformance.title")}
            emptyLabel={t("common.states.empty")}
            labels={{
              search: t("common.actions.search"),
              searchPlaceholder: t("pos.searchPlaceholder"),
              all: t("pos.all"),
              rowsPerPage: t("reports.fields.pageSize"),
              showing: (from, to, total) => `${from}–${to} ${t("reports.labels.of")} ${total}`,
              previousPage: t("common.actions.back"),
              nextPage: t("common.actions.next"),
            }}
          />
        )}
      </div>
    </section>
  );
}
