"use client";

import { useState } from "react";
import { createUuid } from "@restaurant-pos/business-logic";
import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useTranslations } from "next-intl";
import { ChevronDown, CircleX, Printer } from "lucide-react";
import {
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
  Tooltip,
  useToast,
} from "@restaurant-pos/ui";
import {
  DeckEmpty,
  DeckHead,
  DeckMetric,
  DeckPanel,
  DeckSegmented,
  DeckStatus,
  DeckTimeline,
} from "@/components/deck";
import api from "@/lib/api";
import { useDateTime, useMoney } from "@/lib/format";
import { useAuthStore } from "@/store/authStore";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { ErrorState, LoadingSkeleton } from "@/components/common/PageStates";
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

function deckToneFor(status: string): "ready" | "pending" | "preparing" | "completed" | "cancelled" | "active" {
  if (status === "READY") return "ready";
  if (status === "PENDING") return "pending";
  if (status === "PREPARING") return "preparing";
  if (status === "COMPLETED") return "completed";
  if (status === "CANCELLED") return "cancelled";
  return "active";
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
  const [selectedId, setSelectedId] = useState<string | null>(null);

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

  const orders = data ?? [];
  const selectedOrder = orders.find((order) => order.id === selectedId) ?? orders[0] ?? null;
  const activeCount = orders.filter((order) =>
    ["PENDING", "ACCEPTED", "PREPARING", "READY", "SERVED"].includes(order.status),
  ).length;
  const readyCount = orders.filter((order) => order.status === "READY").length;
  const completedCount = orders.filter((order) => order.status === "COMPLETED").length;

  return (
    <div className="deck-wrap space-y-4">
      <DeckHead
        eyebrow={t("nav.orders")}
        title={t("orders.title")}
        actions={
          <DeckSegmented
            label={t("common.labels.status")}
            value={status}
            onChange={setStatus}
            options={[
              { value: "", label: t("orders.all") },
              ...statuses.map((value) => ({ value, label: t(`orders.statuses.${value}`) })),
            ]}
          />
        }
      />

      {isLoading ? <LoadingSkeleton label={t("common.states.loading")} /> : null}
      {isError ? <ErrorState label={t("common.states.error")} /> : null}

      <div className="deck-grid">
        <section className="deck-span-12">
          <DeckPanel eyebrow={t("orders.title")} title={t("orders.all")} flush>
            <div className="grid gap-3 sm:grid-cols-3">
              <DeckMetric label={t("orders.all")} value={orders.length} note={`${activeCount} · ${t("common.labels.status")}`} />
              <DeckMetric label={t("orders.statuses.READY")} value={readyCount} note={t("orders.statuses.PREPARING")} />
              <DeckMetric label={t("orders.statuses.COMPLETED")} value={completedCount} note={t("orders.statuses.SERVED")} />
            </div>
          </DeckPanel>
        </section>

        <section className="deck-span-8">
          <DeckPanel title={t("orders.title")} eyebrow={t("common.labels.status")} flush>
            <div className="overflow-x-auto">
              <table className="deck-ledger">
                <thead>
                  <tr>
                    <th scope="col">{t("orders.title")}</th>
                    <th scope="col">{t("common.labels.table")}</th>
                    <th scope="col">{t("orders.statuses.PENDING")}</th>
                    <th scope="col">{t("common.labels.status")}</th>
                    <th scope="col" className="num">{t("common.labels.items")}</th>
                    <th scope="col" className="num">{t("common.labels.total")}</th>
                    <th scope="col">{t("common.labels.date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id} data-selected={selectedOrder?.id === order.id ? "true" : undefined}>
                      <td>
                        <button
                          type="button"
                          aria-pressed={selectedOrder?.id === order.id}
                          onClick={() => setSelectedId(order.id)}
                          className="text-left font-semibold tabular-nums text-primary"
                        >
                          {order.orderNumber}
                        </button>
                      </td>
                      <td className="tabular-nums">
                        {order.table?.number || t("dashboard.none")}
                      </td>
                      <td>{t(`orders.types.${order.type}`)}</td>
                      <td>
                        <DeckStatus tone={deckToneFor(order.status)}>
                          {t(`orders.statuses.${order.status}`)}
                        </DeckStatus>
                      </td>
                      <td className="num">{(order.items || []).length}</td>
                      <td className="num">{money(Number(order.total || 0))}</td>
                      <td className="tabular-nums">{formatDateTime(order.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!isLoading && !isError && orders.length === 0 ? (
              <div className="p-3">
                <DeckEmpty title={t("orders.noOrders")} detail={t("common.states.empty")} />
              </div>
            ) : null}
          </DeckPanel>
        </section>

        <section className="deck-span-4">
          <DeckPanel
            eyebrow={t("common.labels.status")}
            title={selectedOrder?.orderNumber ?? t("orders.title")}
            actions={selectedOrder ? (
              <DeckStatus tone={deckToneFor(selectedOrder.status)}>
                {t(`orders.statuses.${selectedOrder.status}`)}
              </DeckStatus>
            ) : undefined}
          >
            {selectedOrder ? (
              <div className="space-y-3">
                <DeckTimeline
                  items={[
                    {
                      id: selectedOrder.id,
                      time: formatDateTime(selectedOrder.createdAt),
                      label: t(`orders.statuses.${selectedOrder.status}`),
                      detail: `${t("common.labels.table")}: ${selectedOrder.table?.number || t("dashboard.none")} · ${t(`orders.types.${selectedOrder.type}`)}`,
                    },
                  ]}
                />
                {selectedOrder.items?.length ? (
                  <ul className="divide-y divide-line text-xs">
                    {selectedOrder.items.map((item) => (
                      <li key={item.id} className="flex justify-between gap-3 py-1.5">
                        <span className="min-w-0">
                          {item.menuItem?.name} x{item.quantity}{" "}
                          {item.variantName && `(${item.variantName})`}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums">
                          {money(Number(item.total || 0))}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <DeckEmpty title={t("common.states.empty")} />
                )}
                <div className="flex justify-between border-t border-line pt-3 text-xs">
                  <span className="text-muted">{t("common.labels.total")}</span>
                  <strong className="tabular-nums">{money(Number(selectedOrder.total || 0))}</strong>
                </div>
                <div className="border-t border-line pt-3">
                  <Dropdown
                    selectionMode="single"
                    selectedKeys={new Set([selectedOrder.status])}
                    onSelectionChange={(keys) => {
                      const next = [...keys][0] as OrderStatus | undefined;
                      if (next) requestStatusChange(selectedOrder, next);
                    }}
                  >
                    <DropdownTrigger className="control-input flex h-9 w-full min-w-0 items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate">{t(`orders.statuses.${selectedOrder.status}`)}</span>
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
                  {selectedOrder.status !== "COMPLETED" && selectedOrder.status !== "CANCELLED" ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setPayOrder(selectedOrder);
                          setPaymentKey(createUuid());
                          setAmount(Number(selectedOrder.total || 0));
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
                          onClick={() => setCancelOrder(selectedOrder)}
                          className="size-9"
                        >
                          <CircleX size={16} aria-hidden="true" />
                        </Button>
                      </Tooltip>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <DeckEmpty title={t("orders.noOrders")} detail={t("common.states.empty")} />
            )}
          </DeckPanel>
        </section>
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
