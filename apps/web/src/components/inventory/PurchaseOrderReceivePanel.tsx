"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Alert, Badge, Button, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import api from "@/lib/api";
import { queryKeys } from "@/lib/query/keys";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { toDecimalNumber } from "@/lib/inventory/decimal";
import { defaultReceiveQuantity } from "@/lib/inventory/receiving";
import type { PurchaseOrderItemRecord, PurchaseOrderRecord } from "@/lib/inventory/types";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";

interface PurchaseOrderReceivePanelProps {
  orders: readonly PurchaseOrderRecord[];
  branchId?: string;
  canManage?: boolean;
  loading?: boolean;
  error?: boolean;
}

interface ReceiveLine {
  purchaseOrderItemId: string;
  quantity: number;
}

interface ReceiveVariables {
  orderId: string;
  sourceRef: string;
  lines: ReceiveLine[];
}

interface StockReceiptResult {
  replayed?: boolean;
  movements: Array<{ quantity: string | number }>;
}

type ReceiveFailureReason =
  | "missing-branch"
  | "no-order"
  | "no-lines"
  | "invalid-quantity"
  | "api-error";

type ReceiveOutcome =
  | { kind: "success"; lineCount: number; quantity: number }
  | { kind: "skipped" }
  | { kind: "failure"; reason: ReceiveFailureReason; detail?: string };

type LineBuildResult =
  | { ok: true; lines: ReceiveLine[] }
  | { ok: false; reason: "no-lines" | "invalid-quantity"; detail?: string };

const OUTCOME_TONE = {
  success: "success",
  skipped: "warning",
  failure: "danger",
} as const;

function requestRef(prefix: string): string {
  const suffix =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix}`;
}

function buildReceiveLines(
  order: PurchaseOrderRecord,
  drafts: Readonly<Record<string, string>>,
): LineBuildResult {
  const lines: ReceiveLine[] = [];

  for (const item of order.items ?? []) {
    const remaining = defaultReceiveQuantity(item);
    const raw = drafts[item.id];
    const quantity = raw === undefined ? remaining : Number(raw);

    if (!Number.isFinite(quantity) || quantity < 0) {
      return {
        ok: false,
        reason: "invalid-quantity",
        detail: item.ingredient?.name ?? item.ingredientId,
      };
    }
    if (quantity > remaining) {
      return {
        ok: false,
        reason: "invalid-quantity",
        detail: item.ingredient?.name ?? item.ingredientId,
      };
    }
    if (quantity > 0) {
      lines.push({ purchaseOrderItemId: item.id, quantity });
    }
  }

  return lines.length > 0 ? { ok: true, lines } : { ok: false, reason: "no-lines" };
}

function allReceived(order: PurchaseOrderRecord): boolean {
  const items = order.items ?? [];
  return items.length > 0 && items.every((item) => defaultReceiveQuantity(item) <= 0);
}

export default function PurchaseOrderReceivePanel({
  orders,
  branchId,
  canManage = true,
  loading = false,
  error = false,
}: PurchaseOrderReceivePanelProps) {
  const t = useTranslations();
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<ReceiveOutcome | null>(null);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId),
    [orders, selectedOrderId],
  );
  const alreadyReceived = Boolean(selectedOrder && (selectedOrder.status === "RECEIVED" || allReceived(selectedOrder)));

  const receive = useMutation({
    mutationFn: async ({ orderId, sourceRef, lines }: ReceiveVariables) => {
      return (
        await api.post<StockReceiptResult>(`/ingredients/purchase-orders/${orderId}/receive`, {
          branchId,
          sourceRef,
          lines,
        })
      ).data;
    },
    onSuccess: (_result, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all() });
      setDrafts({});
      setOutcome({
        kind: "success",
        lineCount: variables.lines.length,
        quantity: variables.lines.reduce((total, line) => total + line.quantity, 0),
      });
    },
    onError: (receiveError) => {
      setOutcome({
        kind: "failure",
        reason: "api-error",
        detail: apiError(receiveError),
      });
    },
  });

  function outcomeMessage(value: ReceiveOutcome): string {
    switch (value.kind) {
      case "success":
        return t("inventory.receiving.messages.success", {
          lineCount: value.lineCount,
          quantity: value.quantity,
        });
      case "skipped":
        return t("inventory.receiving.messages.alreadyReceived");
      case "failure":
        switch (value.reason) {
          case "missing-branch":
            return t("inventory.receiving.messages.missingBranch");
          case "no-order":
            return t("inventory.receiving.messages.noOrder");
          case "no-lines":
            return t("inventory.receiving.messages.noLines");
          case "invalid-quantity":
            return t("inventory.receiving.messages.invalidQuantity", {
              item: value.detail ?? "",
            });
          case "api-error":
            return t("inventory.receiving.messages.failure", {
              detail: value.detail ?? t("common.states.error"),
            });
          default:
            return t("common.states.error");
        }
    }
  }

  function handleReceive() {
    if (!branchId) {
      setOutcome({ kind: "failure", reason: "missing-branch" });
      return;
    }
    if (!selectedOrder) {
      setOutcome({ kind: "failure", reason: "no-order" });
      return;
    }
    if (alreadyReceived) {
      setOutcome({ kind: "skipped" });
      return;
    }

    const built = buildReceiveLines(selectedOrder, drafts);
    if (!built.ok) {
      setOutcome({ kind: "failure", reason: built.reason, detail: built.detail });
      return;
    }

    setOutcome(null);
    receive.mutate({
      orderId: selectedOrder.id,
      sourceRef: requestRef("po-receipt"),
      lines: built.lines,
    });
  }

  if (loading) return <LoadingState label={t("common.states.loading")} />;
  if (error) return <ErrorState label={t("common.states.error")} />;

  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="section-title">{t("inventory.sections.purchaseOrders")}</h2>
      </div>
      <div className="panel-body space-y-4">
        {!canManage && (
          <Alert tone="warning" title={t("api.errors.forbidden")} className="px-3 py-2" />
        )}

        {orders.length === 0 ? (
          <EmptyState label={t("common.states.empty")} />
        ) : (
          <>
            <label className="block">
              <span className="field-label">{t("inventory.receiving.selectOrder")}</span>
              <select
                className="control-input w-full min-w-0"
                value={selectedOrderId}
                onChange={(event) => {
                  setSelectedOrderId(event.target.value);
                  setDrafts({});
                  setOutcome(null);
                }}
              >
                <option value="">{t("common.actions.select")}</option>
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {t("inventory.receiving.orderOption", {
                      supplier:
                        order.supplier?.name ??
                        t("inventory.supplierPerformance.unknownSupplier"),
                      id: order.id,
                    })}
                  </option>
                ))}
              </select>
            </label>

            {selectedOrder && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={selectedOrder.status === "RECEIVED" ? "success" : "info"}>
                    {selectedOrder.status ?? "DRAFT"}
                  </Badge>
                  {alreadyReceived && (
                    <Badge tone="warning">
                      {t("inventory.receiving.messages.alreadyReceived")}
                    </Badge>
                  )}
                </div>

                <DataTable<PurchaseOrderItemRecord>
                  data={selectedOrder.items ?? []}
                  columns={
                    [
                      {
                        id: "name",
                        header: t("common.labels.name"),
                        cell: (item) => (
                          <span className="font-medium">
                            {item.ingredient?.name ?? item.ingredientId}
                          </span>
                        ),
                        value: (item) => item.ingredient?.name ?? item.ingredientId,
                        sortable: true,
                      },
                      {
                        id: "ordered",
                        header: t("inventory.receiving.ordered"),
                        cell: (item) => (
                          <span className="tabular-nums">{toDecimalNumber(item.quantity)}</span>
                        ),
                        value: (item) => toDecimalNumber(item.quantity),
                        sortable: true,
                        align: "right",
                      },
                      {
                        id: "received",
                        header: t("inventory.receiving.received"),
                        cell: (item) => (
                          <span className="tabular-nums">{toDecimalNumber(item.receivedQty)}</span>
                        ),
                        value: (item) => toDecimalNumber(item.receivedQty),
                        sortable: true,
                        align: "right",
                      },
                      {
                        id: "remaining",
                        header: t("inventory.receiving.remaining"),
                        cell: (item) => (
                          <span className="tabular-nums">{defaultReceiveQuantity(item)}</span>
                        ),
                        value: (item) => defaultReceiveQuantity(item),
                        sortable: true,
                        align: "right",
                      },
                      {
                        id: "receiveQuantity",
                        header: t("inventory.receiving.receiveQuantity"),
                        cell: (item) => {
                          const remaining = defaultReceiveQuantity(item);
                          return (
                            <input
                              type="number"
                              min={0}
                              max={remaining}
                              step="any"
                              className="table-input w-24 tabular-nums"
                              value={drafts[item.id] ?? String(remaining)}
                              disabled={!canManage || alreadyReceived}
                              onChange={(event) =>
                                setDrafts((current) => ({
                                  ...current,
                                  [item.id]: event.target.value,
                                }))
                              }
                              aria-label={`${t("inventory.receiving.receiveQuantity")} ${
                                item.ingredient?.name ?? item.ingredientId
                              }`}
                            />
                          );
                        },
                        align: "right",
                      },
                    ] satisfies DataTableColumn<PurchaseOrderItemRecord>[]
                  }
                  getRowId={(item) => item.id}
                  ariaLabel={t("inventory.sections.purchaseOrders")}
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

                <div className="toolbar border-t border-line pt-4">
                  <Button
                    type="button"
                    onClick={handleReceive}
                    disabled={!canManage || alreadyReceived || receive.isPending}
                  >
                    {receive.isPending
                      ? t("common.states.saving")
                      : t("inventory.receiving.receive")}
                  </Button>
                </div>
              </div>
            )}

            {outcome && (
              <Alert
                role={outcome.kind === "failure" ? "alert" : "status"}
                aria-live={outcome.kind === "failure" ? "assertive" : "polite"}
                tone={OUTCOME_TONE[outcome.kind]}
                title={outcomeMessage(outcome)}
                className="px-3 py-2"
              />
            )}
          </>
        )}
      </div>
    </section>
  );
}
