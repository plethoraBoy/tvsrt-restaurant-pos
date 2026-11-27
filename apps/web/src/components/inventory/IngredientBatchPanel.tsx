"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { Alert, Badge, Button, type BadgeTone } from "@restaurant-pos/ui";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { toDecimalNumber } from "@/lib/inventory/decimal";
import { useMoney } from "@/lib/format";
import {
  BATCH_USAGE_TYPES,
  buildCreateBatchPayload,
  buildRecordUsagePayload,
  emptyBatchForm,
  type BatchFormState,
  type BatchUsageType,
  type CreateBatchPayload,
  type RecordUsagePayload,
} from "@/lib/inventory/batchForm";
import { filterExpiringBatches, sortExpiringBatches } from "@/lib/inventory/expiry";
import type {
  BatchExpiryStatus,
  ExpiringBatchRecord,
  IngredientBatchRecord,
  IngredientRecord,
  PurchaseOrderRecord,
  SupplierRecord,
  BatchUsageResult,
} from "@/lib/inventory/types";
import { ErrorState, LoadingState } from "@/components/common/PageStates";

interface IngredientBatchPanelProps {
  branchId?: string;
  canManage?: boolean;
  ingredients: readonly IngredientRecord[];
  suppliers: readonly SupplierRecord[];
  purchaseOrders: readonly PurchaseOrderRecord[];
  loading?: boolean;
  error?: boolean;
}

type Outcome =
  | { kind: "created" }
  | { kind: "usage" }
  | { kind: "failure"; detail: string }
  | { kind: "invalid" };

interface UsageVariables {
  batchId: string;
  payload: RecordUsagePayload;
  rowKey: string;
}

const EXPIRY_WINDOWS = [3, 7, 14, 30] as const;
const STATUS_TONE: Record<BatchExpiryStatus, BadgeTone> = {
  expired: "danger",
  today: "warning",
  soon: "info",
};
const OUTCOME_TONE: Record<Outcome["kind"], "success" | "danger" | "warning"> = {
  created: "success",
  usage: "success",
  failure: "danger",
  invalid: "warning",
};

export default function IngredientBatchPanel({
  branchId,
  canManage = true,
  ingredients,
  suppliers,
  purchaseOrders,
  loading = false,
  error = false,
}: IngredientBatchPanelProps) {
  const t = useTranslations();
  const formatter = useFormatter();
  const money = useMoney();
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<BatchFormState>(emptyBatchForm);
  const [days, setDays] = useState<number>(7);
  const [usageDrafts, setUsageDrafts] = useState<Record<string, string>>({});
  const [usageTypes, setUsageTypes] = useState<Record<string, BatchUsageType>>({});
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const batchesQuery = useQuery({
    queryKey: queryKeys.inventory.batches({ branchId }),
    queryFn: async () =>
      (await api.get<IngredientBatchRecord[]>("/ingredients/batches", { params: { branchId } })).data,
    enabled: Boolean(branchId),
    ...queryOptionsFor("inventory"),
  });
  const expiringQuery = useQuery({
    queryKey: queryKeys.inventory.expiringBatches({ branchId, days }),
    queryFn: async () =>
      (
        await api.get<ExpiringBatchRecord[]>("/ingredients/batches/expiring", {
          params: { branchId, days },
        })
      ).data,
    enabled: Boolean(branchId),
    ...queryOptionsFor("inventory"),
  });

  const invalidateBatches = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all() });
  };

  const createBatch = useMutation({
    mutationFn: async (payload: CreateBatchPayload) =>
      (await api.post<IngredientBatchRecord>("/ingredients/batches", payload)).data,
    onSuccess: () => {
      invalidateBatches();
      setDraft(emptyBatchForm());
      setOutcome({ kind: "created" });
    },
    onError: (mutationError: unknown) => {
      setOutcome({ kind: "failure", detail: apiError(mutationError) });
    },
  });

  const recordUsage = useMutation({
    mutationFn: async ({ batchId: id, payload }: UsageVariables) =>
      (await api.post<BatchUsageResult>(`/ingredients/batches/${id}/usage`, payload)).data,
    onSuccess: (_data, variables) => {
      invalidateBatches();
      setUsageDrafts((current) => ({ ...current, [variables.rowKey]: "" }));
      setOutcome({ kind: "usage" });
    },
    onError: (mutationError: unknown) => {
      setOutcome({ kind: "failure", detail: apiError(mutationError) });
    },
  });

  const expiringBatches = useMemo(
    () =>
      sortExpiringBatches(
        filterExpiringBatches(expiringQuery.data ?? [], { days, includeExpired: true }),
      ),
    [expiringQuery.data, days],
  );
  const batches = batchesQuery.data ?? [];

  const formatDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : formatter.dateTime(date, { dateStyle: "medium" });
  };

  const formatQuantity = (value: string | number | null | undefined) =>
    formatter.number(toDecimalNumber(value), { maximumFractionDigits: 3 });

  function outcomeMessage(value: Outcome): string {
    switch (value.kind) {
      case "created":
        return t("inventory.batches.messages.created");
      case "usage":
        return t("inventory.batches.messages.usageRecorded");
      case "failure":
        return t("inventory.batches.messages.failure", { detail: value.detail });
      default:
        return t("inventory.batches.messages.invalidForm");
    }
  }

  function handleCreate() {
    const built = buildCreateBatchPayload(branchId, draft);
    if (!built.ok) {
      setOutcome({ kind: "invalid" });
      return;
    }
    setOutcome(null);
    createBatch.mutate(built.payload);
  }

  function handleUsage(batch: IngredientBatchRecord) {
    const built = buildRecordUsagePayload(
      usageDrafts[batch.id] ?? "",
      usageTypes[batch.id] ?? "USAGE",
    );
    if (!built.ok) {
      setOutcome({ kind: "invalid" });
      return;
    }
    setOutcome(null);
    recordUsage.mutate({ batchId: batch.id, payload: built.payload, rowKey: batch.id });
  }

  if (!branchId) {
    return (
      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("inventory.batches.title")}</h2>
        </div>
        <div className="panel-body">
          <p className="field-help">{t("inventory.batches.messages.missingBranch")}</p>
        </div>
      </section>
    );
  }

  if (loading || batchesQuery.isLoading || expiringQuery.isLoading) {
    return <LoadingState label={t("common.states.loading")} />;
  }
  if (error || batchesQuery.isError || expiringQuery.isError) {
    return <ErrorState label={t("common.states.error")} />;
  }

  return (
    <section className="space-y-4">
      {!canManage && (
        <Alert tone="warning" title={t("api.errors.forbidden")} className="px-3 py-2" />
      )}
      <div className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("inventory.batches.actions.create")}</h2>
        </div>
        <div className="panel-body space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="field-label">{t("inventory.batches.fields.batchCode")}</span>
              <input
                className="control-input w-full min-w-0 w-full min-w-0"
                value={draft.batchCode}
                onChange={(event) => setDraft({ ...draft, batchCode: event.target.value })}
              />
            </label>
            <label className="block">
              <span className="field-label">{t("inventory.batches.fields.ingredient")}</span>
              <select
                className="control-input w-full min-w-0 w-full min-w-0"
                value={draft.ingredientId}
                onChange={(event) => setDraft({ ...draft, ingredientId: event.target.value })}
              >
                <option value="">{t("common.actions.select")}</option>
                {ingredients.map((ingredient) => (
                  <option key={ingredient.id} value={ingredient.id}>
                    {ingredient.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">{t("inventory.batches.fields.quantity")}</span>
              <input
                type="number"
                min={0}
                step="0.001"
                className="control-input w-full min-w-0 tabular-nums"
                value={draft.quantity}
                onChange={(event) => setDraft({ ...draft, quantity: event.target.value })}
              />
            </label>
            <label className="block">
              <span className="field-label">{t("inventory.batches.fields.expiryDate")}</span>
              <input
                type="date"
                className="control-input w-full min-w-0 tabular-nums"
                value={draft.expiryDate}
                onChange={(event) => setDraft({ ...draft, expiryDate: event.target.value })}
              />
            </label>
            <label className="block">
              <span className="field-label">{t("inventory.batches.fields.unitCost")}</span>
              <input
                type="number"
                min={0}
                step="0.01"
                className="control-input w-full min-w-0 tabular-nums"
                value={draft.unitCost}
                onChange={(event) => setDraft({ ...draft, unitCost: event.target.value })}
              />
            </label>
            <label className="block">
              <span className="field-label">{t("inventory.batches.fields.supplier")}</span>
              <select
                className="control-input w-full min-w-0 w-full min-w-0"
                value={draft.supplierId}
                onChange={(event) => setDraft({ ...draft, supplierId: event.target.value })}
              >
                <option value="">{t("common.actions.select")}</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block md:col-span-2">
              <span className="field-label">{t("inventory.batches.fields.purchaseOrder")}</span>
              <select
                className="control-input w-full min-w-0 w-full min-w-0"
                value={draft.purchaseOrderId}
                onChange={(event) => setDraft({ ...draft, purchaseOrderId: event.target.value })}
              >
                <option value="">{t("common.actions.select")}</option>
                {purchaseOrders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {t("inventory.expiry.purchaseOrder", { id: order.id })}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="toolbar border-t border-line pt-4">
            <Button
              type="button"
              onClick={handleCreate}
              disabled={!canManage || createBatch.isPending}
            >
              {createBatch.isPending ? t("common.states.saving") : t("inventory.batches.actions.create")}
            </Button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("inventory.expiry.title")}</h2>
        </div>
        <div className="panel-body space-y-4">
          <div className="toolbar">
            {EXPIRY_WINDOWS.map((value) => (
              <Button
                type="button"
                key={value}
                size="sm"
                variant={days === value ? "primary" : "outline"}
                onClick={() => setDays(value)}
              >
                {t("inventory.expiry.withinDays", { days: value })}
              </Button>
            ))}
          </div>
          {expiringBatches.length === 0 ? (
            <p className="field-help">{t("inventory.expiry.noExpiring")}</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {expiringBatches.map((batch) => (
                <article key={batch.id} className="space-y-2 rounded-[var(--radius-md)] border border-line bg-surface p-3">
                  <p className="text-sm font-medium text-foreground">
                    {t("inventory.expiry.batchSummary", {
                      name: batch.ingredient.name ?? batch.ingredientId,
                      code: batch.batchCode,
                      quantity: formatQuantity(batch.quantity),
                      unit: batch.ingredient.unit ?? "",
                    })}
                  </p>
                  <div className="toolbar justify-between gap-2">
                    <span className="field-help tabular-nums">
                      {t("common.labels.date")}: {formatDate(batch.expiryDate)}
                    </span>
                    <Badge tone={STATUS_TONE[batch.expiryStatus]}>
                      {t(`inventory.expiry.status.${batch.expiryStatus}`)}
                    </Badge>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("inventory.batches.listTitle")}</h2>
        </div>
        <div className="panel-body">
          {batches.length === 0 ? (
            <p className="field-help">{t("inventory.batches.empty")}</p>
          ) : (
            <div className="space-y-3">
              {batches.map((batch) => (
                <article key={batch.id} className="space-y-2 rounded-[var(--radius-md)] border border-line bg-surface p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-foreground">
                      {t("inventory.expiry.batchSummary", {
                        name: batch.ingredient.name ?? batch.ingredientId,
                        code: batch.batchCode,
                        quantity: formatQuantity(batch.quantity),
                        unit: batch.ingredient.unit ?? "",
                      })}
                    </h3>
                    <span className="field-help tabular-nums">{formatDate(batch.expiryDate)}</span>
                  </div>
                  <div className="field-help">
                    {t("inventory.expiry.supplier", {
                      name: batch.supplier?.name ?? t("inventory.supplierPerformance.unknownSupplier"),
                    })}
                  </div>
                  {batch.purchaseOrder && (
                    <div className="field-help">
                      {t("inventory.expiry.purchaseOrder", { id: batch.purchaseOrder.id })}
                    </div>
                  )}
                  {batch.unitCost !== null && batch.unitCost !== undefined && (
                    <div className="field-help tabular-nums">
                      {t("inventory.batches.fields.unitCost")}: {money(toDecimalNumber(batch.unitCost))}
                    </div>
                  )}
                  <div className="toolbar flex-wrap border-t border-line pt-3">
                    <input
                      type="number"
                      min={0}
                      step="0.001"
                      className="table-input w-24 tabular-nums"
                      value={usageDrafts[batch.id] ?? ""}
                      onChange={(event) =>
                        setUsageDrafts((current) => ({ ...current, [batch.id]: event.target.value }))
                      }
                    />
                    <select
                      className="table-input w-32"
                      value={usageTypes[batch.id] ?? "USAGE"}
                      onChange={(event) =>
                        setUsageTypes((current) => ({
                          ...current,
                          [batch.id]: event.target.value as BatchUsageType,
                        }))
                      }
                    >
                      {BATCH_USAGE_TYPES.map((value) => (
                        <option key={value} value={value}>
                          {t(`inventory.batches.usageTypes.${value}`)}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleUsage(batch)}
                      disabled={!canManage || recordUsage.isPending}
                    >
                      {t("inventory.batches.actions.recordUsage")}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {outcome && (
        <Alert
          role={outcome.kind === "failure" ? "alert" : "status"}
          aria-live={outcome.kind === "failure" ? "assertive" : "polite"}
          tone={OUTCOME_TONE[outcome.kind]}
          title={outcomeMessage(outcome)}
          className="px-3 py-2"
        />
      )}
    </section>
  );
}
