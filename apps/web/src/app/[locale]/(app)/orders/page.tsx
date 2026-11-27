"use client";

import { useState } from "react";
import { createUuid } from "@restaurant-pos/business-logic";
import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useTranslations } from "next-intl";
import { ChevronDown, CircleX, Printer } from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
  Field,
  Input,
  Tabs,
  type BadgeTone,
  TabsList,
  TabsTrigger,
  Tooltip,
  useToast,
} from "@restaurant-pos/ui";
import api from "@/lib/api";
import { useDateTime, useMoney } from "@/lib/format";
import { useAuthStore } from "@/store/authStore";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common/PageStates";
import { DialogActions } from "@/components/common/DialogActions";
import { setHash, useHash } from "@/hooks/useHash";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";

const statuses = ["PENDING", "ACCEPTED", "PREPARING", "READY", "SERVED", "COMPLETED", "CANCELLED"] as const;
const methods = ["CASH", "UPI", "CARD", "QR", "ONLINE"] as const;

type OrderStatus = (typeof statuses)[number];
type PaymentMethod = (typeof methods)[number];

interface OrderItemRecord {
  id: string;
  quantity: number;
  variantName?: string | null;
  total: string | number;
  menuItem?: { name?: string | null } | null;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  type: string;
  status: string;
  total: string | number;
  createdAt: string;
  table?: { number?: string | number | null } | null;
  items?: OrderItemRecord[] | null;
}

interface InvoiceRecord {
  invoiceNumber: string;
  cgst: string | number;
  sgst: string | number;
}

const statusBadgeTone: Record<string, BadgeTone> = {
  PENDING: "warning",
  ACCEPTED: "info",
  PREPARING: "info",
  READY: "warning",
  SERVED: "info",
  COMPLETED: "success",
  CANCELLED: "danger",
};

function badgeToneFor(status: string): BadgeTone {
  return statusBadgeTone[status] ?? "neutral";
}

export default function OrdersPage() {
  const t = useTranslations();
  const { toast } = useToast();
  const apiError = useApiErrorMessage();
  const money = useMoney();
  const formatDateTime = useDateTime();
  const queryClient = useQueryClient();
  const branchId = useAuthStore((state) => state.user?.branchId);
  // Sidebar process links use /orders#<STATUS> to open a focused queue;
  // changing the status filter writes the same hash back to the URL.
  const hash = useHash();
  const status = (statuses as readonly string[]).includes(hash) ? hash : "";
  const setStatus = (value: string) => setHash(value);

  const [payOrder, setPayOrder] = useState<OrderRecord | null>(null);
  // Created once when a payment dialog opens. Retries of the same submission
  // reuse it so the backend can replay instead of recording a second payment.
  const [paymentKey, setPaymentKey] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [amount, setAmount] = useState(0);
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [cancelOrder, setCancelOrder] = useState<OrderRecord | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: queryKeys.orders.list({ branchId, status }),
    queryFn: async () =>
      (await api.get<OrderRecord[]>("/orders", { params: { branchId, status: status || undefined } })).data,
    ...queryOptionsFor("orders"),
    placeholderData: keepPreviousData,
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status: nextStatus }: { id: string; status: string }) =>
      (await api.patch(`/orders/${id}/status`, { status: nextStatus })).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() });
      toast({ title: t("common.states.success"), tone: "success" });
      setCancelOrder(null);
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const closePaymentDialog = () => {
    setPayOrder(null);
    setPaymentKey(null);
  };

  const pay = useMutation({
    mutationFn: async () => {
      if (!payOrder || !paymentKey) throw new Error("Missing payment attempt");
      return (
        await api.post("/payments", { orderId: payOrder.id, method, amount }, {
          headers: { "Idempotency-Key": paymentKey },
        })
      ).data;
    },
    onSuccess: async () => {
      if (!payOrder) return;
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() });
      const detail = await queryClient.fetchQuery({
        queryKey: queryKeys.orders.invoice(payOrder.id),
        queryFn: async () =>
          (await api.get<{ invoice?: InvoiceRecord | null }>(`/orders/${payOrder.id}`)).data,
      });
      setInvoice(detail.invoice ?? null);
      toast({ title: t("orders.paymentRecorded"), tone: "success" });
      closePaymentDialog();
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const requestStatusChange = (order: OrderRecord, nextStatus: string) => {
    if (nextStatus === "CANCELLED") {
      setCancelOrder(order);
      return;
    }
    updateStatus.mutate({ id: order.id, status: nextStatus });
  };

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <div className="page-header flex-col! items-stretch! justify-start! xl:flex-row! xl:items-end! xl:justify-between!">
        <div className="min-w-0">
          <h1 className="page-title">{t("orders.title")}</h1>
        </div>
        <div className="min-w-0 max-w-full">
          <Tabs
            value={status}
            onValueChange={setStatus}
            variant="secondary"
            align="start"
          >
            <TabsList label={t("common.labels.status")}>
              <TabsTrigger value="">{t("orders.all")}</TabsTrigger>
              {statuses.map((value) => (
                <TabsTrigger key={value} value={value}>
                  {t(`orders.statuses.${value}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </div>

      {isLoading ? <LoadingSkeleton label={t("common.states.loading")} /> : null}
      {isError ? <ErrorState label={t("common.states.error")} /> : null}

      <div className="grid gap-3 xl:grid-cols-2">
        {(data || []).map((order) => (
          <article
            key={order.id}
            className="card p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-semibold tabular-nums">{order.orderNumber}</span>
                  <Badge>{t(`orders.types.${order.type}`)}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                  <span className="tabular-nums">
                    {t("common.labels.table")}: {order.table?.number || t("dashboard.none")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {money(Number(order.total || 0))}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDateTime(order.createdAt)}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={badgeToneFor(order.status)}>
                  {t(`orders.statuses.${order.status}`)}
                </Badge>
                <Dropdown
                  selectionMode="single"
                  selectedKeys={new Set([order.status])}
                  onSelectionChange={(keys) => {
                    const next = [...keys][0] as OrderStatus | undefined;
                    if (next) requestStatusChange(order, next);
                  }}
                >
                  <DropdownTrigger className="control-input w-full min-w-0 flex h-9 min-w-36 items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate">{t(`orders.statuses.${order.status}`)}</span>
                    <ChevronDown size={14} aria-hidden className="shrink-0 text-muted" />
                  </DropdownTrigger>
                  <DropdownContent label={t("common.labels.status")}>
                    {statuses.map((value) => (
                      <DropdownItem key={value} id={value}>
                        {t(`orders.statuses.${value}`)}
                      </DropdownItem>
                    ))}
                  </DropdownContent>
                </Dropdown>
                {order.status !== "COMPLETED" && order.status !== "CANCELLED" ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setPayOrder(order);
                        setPaymentKey(createUuid());
                        setAmount(Number(order.total || 0));
                        setInvoice(null);
                      }}
                      className="text-xs"
                    >
                      {t("common.actions.pay")}
                    </Button>
                    <Tooltip content={t("orders.statuses.CANCELLED")}>
                      <Button
                        type="button"
                        variant="outline"
                        isIconOnly
                        aria-label={t("orders.statuses.CANCELLED")}
                        onClick={() => setCancelOrder(order)}
                        className="size-9"
                      >
                        <CircleX size={16} aria-hidden="true" />
                      </Button>
                    </Tooltip>
                  </>
                ) : null}
              </div>
            </div>
            <ul className="mt-3 divide-y divide-line text-sm">
              {(order.items || []).map((item) => (
                <li key={item.id} className="flex justify-between gap-3 py-1.5">
                  <span className="text-foreground">
                    {item.menuItem?.name} x{item.quantity}{" "}
                    {item.variantName && `(${item.variantName})`}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {money(Number(item.total || 0))}
                  </span>
                </li>
              ))}
            </ul>
          </article>
        ))}
        {!isLoading && !data?.length && !isError ? (
          <EmptyState label={t("orders.noOrders")} className="xl:col-span-2" />
        ) : null}
      </div>

      <Dialog
        open={payOrder !== null}
        onOpenChange={(open) => {
          if (!open) closePaymentDialog();
        }}
      >
        <DialogContent closeLabel={t("common.actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {t("orders.paymentTitle", { orderNumber: payOrder?.orderNumber ?? "" })}
            </DialogTitle>
          </DialogHeader>
          <div className="rounded-[var(--radius-md)] border border-line bg-surface p-4 text-sm">
            <div className="flex justify-between gap-3">
              <span className="muted">{t("common.labels.total")}</span>
              <span className="font-semibold tabular-nums">
                {money(Number(payOrder?.total || 0))}
              </span>
            </div>
          </div>
          <Field label={t("common.labels.method")} htmlFor="payment-method">
            <select
              id="payment-method"
              className="control-input w-full min-w-0 w-full min-w-0"
              value={method}
              aria-label={t("common.labels.method")}
              onChange={(event) => setMethod(event.target.value as PaymentMethod)}
            >
              {methods.map((value) => (
                <option key={value} value={value}>
                  {t(`orders.methods.${value}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("common.labels.amount")} htmlFor="payment-amount">
            <Input
              id="payment-amount"
              className="tabular-nums"
              type="number"
              value={amount}
              aria-label={t("common.labels.amount")}
              onChange={(event) => setAmount(Number(event.target.value))}
            />
          </Field>
          <DialogActions
            cancelLabel={t("common.actions.cancel")}
            confirmLabel={t("orders.recordPayment")}
            onCancel={closePaymentDialog}
            onConfirm={() => pay.mutate()}
            disabled={pay.isPending}
          />
          {invoice ? (
            <div className="space-y-2 rounded-[var(--radius-md)] border border-line bg-surface p-4 text-sm">
              <div className="eyebrow">{t("orders.invoice")}</div>
              <div className="flex justify-between gap-2">
                <span className="muted">{t("orders.invoice")}</span>
                <span className="font-semibold tabular-nums">{invoice.invoiceNumber}</span>
              </div>
              <div className="flex flex-wrap gap-x-3 text-muted tabular-nums">
                <span>{t("orders.cgst")}: {money(Number(invoice.cgst || 0))}</span>
                <span>{t("orders.sgst")}: {money(Number(invoice.sgst || 0))}</span>
              </div>
              <Button type="button" variant="outline" onClick={() => window.print()}>
                <Printer size={14} aria-hidden="true" />
                {t("orders.printReceipt")}
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={cancelOrder !== null}
        onOpenChange={(open) => {
          if (!open) setCancelOrder(null);
        }}
        title={t("orders.cancelTitle")}
        description={t("orders.cancelDescription")}
        recordName={cancelOrder?.orderNumber ?? "—"}
        recordId={cancelOrder?.id ?? "—"}
        module={t("nav.orders")}
        level="critical"
        impactWarning={t("orders.cancelDescription")}
        confirmLabel={t("common.actions.confirm")}
        cancelLabel={t("common.actions.cancel")}
        closeLabel={t("common.actions.close")}
        loading={updateStatus.isPending}
        onConfirm={() =>
          cancelOrder
            ? updateStatus.mutateAsync({ id: cancelOrder.id, status: "CANCELLED" })
            : undefined
        }
      />
    </div>
  );
}
