"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { FileText, MessageCircle, Printer } from "lucide-react";
import { Button, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useDateTime, useMoney } from "@/lib/format";
import { usePermissions } from "@/hooks/usePermissions";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { BusinessPageHeader } from "@/components/business/BusinessPageHeader";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { safeExternalUrl } from "@/components/business/invoices";
import type { InvoiceRecord, OrderWithInvoiceRecord } from "@/components/business/types";

type InvoiceAction = "pdf" | "receipt" | "share";

interface InvoiceRow {
  order: OrderWithInvoiceRecord;
  invoice: InvoiceRecord;
}

function openInNewTab(url: string) {
  const preview = window.open("", "_blank");
  if (preview) {
    preview.location.href = url;
    return;
  }
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener,noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function InvoicesPage() {
  const t = useTranslations("business");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const apiError = useApiErrorMessage();
  const money = useMoney();
  const dateTime = useDateTime();
  const { can } = usePermissions();
  const canView = can("payments.view");

  const [error, setError] = useState("");
  const [pending, setPending] = useState<Record<string, InvoiceAction | undefined>>({});

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.forInvoices(),
    queryFn: async () => (await api.get<{ items: OrderWithInvoiceRecord[] }>("/orders")).data.items ?? [],
    enabled: canView,
    ...queryOptionsFor("orders"),
  });

  const rows = useMemo<InvoiceRow[]>(
    () =>
      (ordersQuery.data ?? [])
        .filter((order): order is OrderWithInvoiceRecord & { invoice: InvoiceRecord } => Boolean(order.invoice))
        .map((order) => ({ order, invoice: order.invoice })),
    [ordersQuery.data],
  );

  const runAction = async (row: InvoiceRow, action: InvoiceAction) => {
    const key = `${row.invoice.id}:${action}`;
    setError("");
    setPending((current) => ({ ...current, [key]: action }));
    try {
      if (action === "share") {
        const response = await api.get<{ url?: string } | string>(
          `/invoices/${row.invoice.id}/share/whatsapp`,
        );
        const rawUrl = typeof response.data === "string" ? response.data : response.data?.url;
        const url = safeExternalUrl(rawUrl);
        if (!url) throw new Error(common("states.error"));
        window.open(url, "_blank", "noopener,noreferrer");
        return;
      }

      const response = await api.get<Blob | string>(`/invoices/${row.invoice.id}/${action}`, {
        responseType: action === "pdf" ? "blob" : "text",
      });
      const blob =
        response.data instanceof Blob
          ? response.data
          : new Blob([String(response.data ?? "")], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      openInNewTab(url);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (actionError) {
      setError(apiError(actionError));
    } finally {
      setPending((current) => ({ ...current, [key]: undefined }));
    }
  };

  if (!canView) {
    return (
      <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
        <BusinessPageHeader title={nav("invoices")} subtitle={t("invoices.subtitle")} />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  const columns: DataTableColumn<InvoiceRow>[] = [
    {
      id: "invoice",
      header: t("common.invoice"),
      cell: (row) => (
        <div className="min-w-0">
          <div className="font-medium text-foreground">{row.invoice.invoiceNumber}</div>
          <div className="text-xs text-muted">#{row.order.orderNumber}</div>
        </div>
      ),
      value: (row) => `${row.invoice.invoiceNumber} ${row.order.orderNumber}`,
      sortable: true,
    },
    {
      id: "date",
      header: t("common.date"),
      cell: (row) => (row.invoice.createdAt ? dateTime(row.invoice.createdAt) : "—"),
      value: (row) => row.invoice.createdAt ?? "",
      sortable: true,
    },
    {
      id: "total",
      header: t("common.amount"),
      cell: (row) => <span className="tabular-nums">{money(Number(row.invoice.total || 0))}</span>,
      value: (row) => Number(row.invoice.total || 0),
      sortable: true,
    },
    {
      id: "actions",
      header: common("actions.viewAll"),
      align: "right",
      cell: (row) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            isPending={pending[`${row.invoice.id}:pdf`] === "pdf"}
            onClick={() => void runAction(row, "pdf")}
          >
            <FileText size={14} aria-hidden /> {t("invoices.pdf")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            isPending={pending[`${row.invoice.id}:receipt`] === "receipt"}
            onClick={() => void runAction(row, "receipt")}
          >
            <Printer size={14} aria-hidden /> {t("invoices.receipt")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            isPending={pending[`${row.invoice.id}:share`] === "share"}
            onClick={() => void runAction(row, "share")}
          >
            <MessageCircle size={14} aria-hidden /> {t("invoices.whatsapp")}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <BusinessPageHeader title={nav("invoices")} subtitle={t("invoices.subtitle")} />

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("invoices.title")}</h2>
          <span className="text-xs text-muted tabular-nums">{rows.length}</span>
        </div>
        <div className="panel-body space-y-3">
          {ordersQuery.isLoading ? <LoadingState label={common("states.loading")} /> : null}
          {ordersQuery.isError ? <ErrorState label={common("states.error")} /> : null}
          {error ? <ErrorState label={error} /> : null}
          {!ordersQuery.isLoading && !ordersQuery.isError ? (
            rows.length ? (
              <DataTable<InvoiceRow>
                data={rows}
                columns={columns}
                getRowId={(row) => row.invoice.id}
                ariaLabel={nav("invoices")}
                emptyLabel={common("states.empty")}
                labels={{
                  search: common("actions.search"),
                  all: common("actions.select"),
                  showing: (from, to, total) => `${from}-${to} / ${total}`,
                  previousPage: common("actions.back"),
                  nextPage: common("actions.next"),
                }}
              />
            ) : (
              <EmptyState label={common("states.empty")} />
            )
          ) : null}
        </div>
      </section>
    </div>
  );
}
