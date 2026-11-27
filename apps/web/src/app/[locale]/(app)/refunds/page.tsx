"use client";

import { useMemo, useState } from "react";
import { createUuid } from "@restaurant-pos/business-logic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";
import { Button, Field, Input, TextArea, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useDateTime, useMoney } from "@/lib/format";
import { usePermissions } from "@/hooks/usePermissions";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { BusinessDialog } from "@/components/business/BusinessDialog";
import { BusinessPageHeader } from "@/components/business/BusinessPageHeader";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { StatusBadge } from "@/components/business/StatusBadge";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import {
  buildRefundPayload,
  canIssueRefund,
  type RefundFormValues,
  type RefundPayload,
} from "@/components/business/forms";
import type { OrderWithInvoiceRecord, RefundRecord } from "@/components/business/types";

const emptyForm: RefundFormValues = { orderId: "", amount: "", reason: "" };

function paidTotal(order: OrderWithInvoiceRecord): number {
  return (order.payments ?? []).reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0,
  );
}

interface PendingRefund {
  payload: RefundPayload;
  /** Generated once per submission so confirmation retries replay safely. */
  idempotencyKey: string;
}

export default function RefundsPage() {
  const t = useTranslations("business");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const apiError = useApiErrorMessage();
  const money = useMoney();
  const dateTime = useDateTime();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canRefund = can("payments.refund");

  const [show, setShow] = useState(false);
  const [form, setForm] = useState<RefundFormValues>(emptyForm);
  const [error, setError] = useState("");
  const [pendingRefund, setPendingRefund] = useState<PendingRefund | null>(null);
  const [localHistory, setLocalHistory] = useState<RefundRecord[]>([]);

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.forRefunds(),
    queryFn: async () => (await api.get<OrderWithInvoiceRecord[]>("/orders")).data,
    enabled: canRefund,
    ...queryOptionsFor("orders"),
  });
  const orders = (ordersQuery.data ?? []).filter((order) => paidTotal(order) > 0);

  // Refund history is optional: the endpoint is not exposed by every backend
  // version, so a missing/unavailable endpoint simply hides that section.
  const historyQuery = useQuery({
    queryKey: queryKeys.orders.refundHistory(),
    queryFn: async (): Promise<RefundRecord[]> => {
      try {
        return (await api.get<RefundRecord[]>("/payments/refunds")).data ?? [];
      } catch {
        return [];
      }
    },
    enabled: canRefund,
    ...queryOptionsFor("orders"),
    retry: false,
  });

  const history = useMemo(() => {
    const merged = new Map<string, RefundRecord>();
    [...(historyQuery.data ?? []), ...localHistory].forEach((refund) => merged.set(refund.id, refund));
    return [...merged.values()].sort(
      (left, right) => new Date(right.createdAt ?? 0).getTime() - new Date(left.createdAt ?? 0).getTime(),
    );
  }, [historyQuery.data, localHistory]);

  const refund = useMutation({
    mutationFn: async ({ payload, idempotencyKey }: PendingRefund) =>
      (
        await api.post<RefundRecord>("/payments/refund", payload, {
          headers: { "Idempotency-Key": idempotencyKey },
        })
      ).data,
    onSuccess: async (created) => {
      setLocalHistory((current) => [created, ...current]);
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() });
      setShow(false);
      setForm(emptyForm);
      setError("");
      setPendingRefund(null);
    },
    onError: (mutationError) => {
      // Keep the pending attempt so a retry reuses its idempotency key.
      setError(apiError(mutationError));
    },
  });

  const selectedOrder = orders.find((order) => order.id === form.orderId);
  const paid = selectedOrder ? paidTotal(selectedOrder) : 0;
  const alreadyRefunded = history
    .filter((entry) => entry.orderId === form.orderId)
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);

  const submit = () => {
    const result = buildRefundPayload(form);
    if (!result.ok || !canIssueRefund(result.payload.amount, paid, alreadyRefunded)) {
      setError(common("states.error"));
      return;
    }
    setPendingRefund({ payload: result.payload, idempotencyKey: createUuid() });
  };

  if (!canRefund) {
    return (
      <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
        <BusinessPageHeader title={nav("refunds")} subtitle={t("refunds.subtitle")} />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  const columns: DataTableColumn<OrderWithInvoiceRecord>[] = [
    {
      id: "order",
      header: t("common.order"),
      cell: (order) => (
        <div className="min-w-0">
          <div className="font-medium text-foreground">#{order.orderNumber}</div>
          <div className="text-xs text-muted">{order.customer?.name || "—"}</div>
        </div>
      ),
      value: (order) => `${order.orderNumber} ${order.customer?.name ?? ""}`,
      sortable: true,
    },
    {
      id: "paid",
      header: t("common.amount"),
      cell: (order) => <span className="tabular-nums">{money(paidTotal(order))}</span>,
      value: (order) => paidTotal(order),
      sortable: true,
    },
    {
      id: "status",
      header: t("common.status"),
      cell: (order) => <StatusBadge status={order.status ?? ""} label={order.status ?? "—"} />,
      value: (order) => order.status ?? "",
      sortable: true,
    },
    {
      id: "date",
      header: t("common.date"),
      cell: (order) => (order.createdAt ? dateTime(order.createdAt) : "—"),
      value: (order) => order.createdAt ?? "",
      sortable: true,
    },
    {
      id: "actions",
      header: common("actions.edit"),
      align: "right",
      cell: (order) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setForm({ orderId: order.id, amount: "", reason: "" });
            setError("");
            setShow(true);
          }}
        >
          <RotateCcw size={14} aria-hidden /> {t("refunds.issue")}
        </Button>
      ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <BusinessPageHeader title={nav("refunds")} subtitle={t("refunds.subtitle")} />

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("refunds.title")}</h2>
          <span className="text-xs text-muted tabular-nums">{orders.length}</span>
        </div>
        <div className="panel-body space-y-3">
          {ordersQuery.isLoading ? <LoadingState label={common("states.loading")} /> : null}
          {ordersQuery.isError ? <ErrorState label={common("states.error")} /> : null}
          {error ? <ErrorState label={error} /> : null}
          {!ordersQuery.isLoading && !ordersQuery.isError ? (
            orders.length ? (
              <DataTable<OrderWithInvoiceRecord>
                data={orders}
                columns={columns}
                getRowId={(order) => order.id}
                ariaLabel={nav("refunds")}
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

      {history.length ? (
        <section className="panel">
          <div className="panel-header">
            <h2 className="section-title">{t("refunds.title")}</h2>
          </div>
          <div className="panel-body">
            <DataTable<RefundRecord>
              data={history}
              columns={[
                {
                  id: "order",
                  header: t("common.order"),
                  cell: (entry) => entry.orderId,
                  value: (entry) => entry.orderId,
                },
                {
                  id: "amount",
                  header: t("common.amount"),
                  cell: (entry) => <span className="tabular-nums">{money(Number(entry.amount || 0))}</span>,
                  value: (entry) => Number(entry.amount || 0),
                },
                {
                  id: "reason",
                  header: t("common.reason"),
                  cell: (entry) => entry.reason || "—",
                  value: (entry) => entry.reason ?? "",
                },
                {
                  id: "createdAt",
                  header: t("common.createdAt"),
                  cell: (entry) => (entry.createdAt ? dateTime(entry.createdAt) : "—"),
                  value: (entry) => entry.createdAt ?? "",
                },
              ]}
              getRowId={(entry) => entry.id}
              ariaLabel={t("refunds.title")}
              emptyLabel={common("states.empty")}
            />
          </div>
        </section>
      ) : null}

      <BusinessDialog
        open={show}
        onOpenChange={setShow}
        title={t("refunds.issue")}
        closeLabel={common("actions.close")}
        cancelLabel={common("actions.cancel")}
        confirmLabel={common("actions.confirm")}
        onConfirm={submit}
        confirmDisabled={refund.isPending}
      >
        <Field label={t("common.order")} htmlFor="refund-order">
          <select
            id="refund-order"
            className="control-input w-full min-w-0"
            value={form.orderId}
            onChange={(event) => setForm({ ...form, orderId: event.target.value })}
          >
            <option value="">{common("actions.select")}</option>
            {orders.map((order) => (
              <option key={order.id} value={order.id}>#{order.orderNumber} · {money(paidTotal(order))}</option>
            ))}
          </select>
        </Field>
        <p className="field-help tabular-nums">
          {t("common.amount")}: {money(paid)} / {money(Math.max(0, paid - alreadyRefunded))}
        </p>
        <Field label={t("common.amount")} htmlFor="refund-amount">
          <Input
            id="refund-amount"
            type="number"
            min={0}
            step="any"
            value={form.amount}
            onChange={(event) => setForm({ ...form, amount: event.target.value })}
          />
        </Field>
        <Field label={t("common.reason")} htmlFor="refund-reason">
          <TextArea
            id="refund-reason"
            value={form.reason}
            onChange={(event) => setForm({ ...form, reason: event.target.value })}
          />
        </Field>
        {error ? <p role="alert" className="field-help text-danger">{error}</p> : null}
      </BusinessDialog>

      <ConfirmationDialog
        open={pendingRefund !== null}
        onOpenChange={(open) => { if (!open && !refund.isPending) setPendingRefund(null); }}
        onConfirm={() => (pendingRefund ? refund.mutateAsync(pendingRefund) : undefined)}
        title={`${common("actions.confirm")} ${t("refunds.issue")}?`}
        description={`${t("refunds.subtitle")} · ${money(pendingRefund?.payload.amount ?? 0)}`}
        recordName={`#${selectedOrder?.orderNumber ?? form.orderId}`}
        recordId={pendingRefund?.payload.orderId ?? "—"}
        module={nav("refunds")}
        level="critical"
        impactWarning={t("refunds.subtitle")}
        confirmLabel={t("refunds.issue")}
        cancelLabel={common("actions.cancel")}
        closeLabel={common("actions.close")}
        loading={refund.isPending}
      />
    </div>
  );
}
