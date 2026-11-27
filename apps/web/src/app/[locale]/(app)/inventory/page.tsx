"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Field,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@restaurant-pos/ui";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { usePermissions } from "@/hooks/usePermissions";
import { useMoney } from "@/lib/format";
import { toDecimalNumber } from "@/lib/inventory/decimal";
import IngredientBatchPanel from "@/components/inventory/IngredientBatchPanel";
import LowStockAlerts, { type ReorderAlertRecord } from "@/components/inventory/LowStockAlerts";
import PurchaseOrderReceivePanel from "@/components/inventory/PurchaseOrderReceivePanel";
import SupplierPerformanceSummary from "@/components/inventory/SupplierPerformanceSummary";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import type {
  IngredientRecord,
  InventoryRecord,
  PurchaseOrderRecord,
  SupplierRecord,
} from "@/lib/inventory/types";
import { useAuthStore } from "@/store/authStore";
import { setHash, useHash } from "@/hooks/useHash";

const tabs = ["stock", "ingredients", "batches", "suppliers", "purchaseOrders"] as const;

interface AdjustVariables {
  ingredientId: string;
  quantity: number;
  reason: string;
}

interface AdjustForm {
  quantity: string;
  reason: string;
}

function requestRef(prefix: string): string {
  const suffix =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix}`;
}

export default function InventoryPage() {
  const t = useTranslations();
  const money = useMoney();
  const queryClient = useQueryClient();
  const apiError = useApiErrorMessage();
  const canManage = usePermissions().can("inventory.manage");
  const branchId = useAuthStore((state) => state.user?.branchId);
  // Sidebar process links use /inventory#<tab> so staff land directly on the
  // right workflow step; tab clicks update the same hash to keep them in sync.
  const hash = useHash();
  const tab = (tabs as readonly string[]).includes(hash)
    ? (hash as (typeof tabs)[number])
    : "ingredients";
  const setTab = (value: string) => setHash(value === "ingredients" ? "" : value);

  const [ingredientForm, setIngredientForm] = useState({
    name: "",
    unit: "",
    minStock: 0,
    costPerUnit: 0,
  });
  const [showIngredient, setShowIngredient] = useState(false);
  const [ingredientError, setIngredientError] = useState("");
  const [adjustForms, setAdjustForms] = useState<Record<string, AdjustForm>>({});
  const [adjustErrors, setAdjustErrors] = useState<Record<string, string>>({});

  const ingredientsQuery = useQuery({
    queryKey: queryKeys.inventory.ingredients(),
    queryFn: async () => (await api.get<IngredientRecord[]>("/ingredients")).data,
    ...queryOptionsFor("inventory"),
  });
  const inventoryQuery = useQuery({
    queryKey: queryKeys.inventory.stock(branchId),
    queryFn: async () =>
      (await api.get<InventoryRecord[]>("/ingredients/inventory", { params: { branchId } })).data,
    ...queryOptionsFor("inventory"),
  });
  const reorderAlertsQuery = useQuery({
    queryKey: queryKeys.inventory.reorderAlerts(branchId),
    queryFn: async () =>
      (await api.get<ReorderAlertRecord[]>("/ingredients/reorder/alerts", { params: { branchId } })).data,
    ...queryOptionsFor("inventory"),
  });
  const suppliersQuery = useQuery({
    queryKey: queryKeys.inventory.suppliers(),
    queryFn: async () => (await api.get<SupplierRecord[]>("/ingredients/suppliers")).data,
    ...queryOptionsFor("inventory"),
  });
  const purchaseOrdersQuery = useQuery({
    queryKey: queryKeys.inventory.purchaseOrders(),
    queryFn: async () =>
      (await api.get<PurchaseOrderRecord[]>("/ingredients/purchase-orders", { params: { branchId } })).data,
    ...queryOptionsFor("inventory"),
  });

  const ingredients = ingredientsQuery.data ?? [];
  const inventory = inventoryQuery.data ?? [];
  const reorderAlerts = reorderAlertsQuery.data ?? [];
  const suppliers = suppliersQuery.data ?? [];
  const purchaseOrders = purchaseOrdersQuery.data ?? [];

  const invalidateStockViews = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all() });
  };

  const saveIngredient = useMutation({
    mutationFn: async () => (await api.post<IngredientRecord>("/ingredients", ingredientForm)).data,
    onSuccess: () => {
      invalidateStockViews();
      setIngredientError("");
      setShowIngredient(false);
      setIngredientForm({ name: "", unit: "", minStock: 0, costPerUnit: 0 });
    },
    onError: (error) => setIngredientError(apiError(error)),
  });

  const adjust = useMutation({
    mutationFn: async ({ ingredientId, quantity, reason }: AdjustVariables) => {
      const ref = requestRef("manual-adjust");
      return (
        await api.post("/ingredients/inventory/adjust", {
          branchId,
          ingredientId,
          quantity,
          type: "ADJUSTMENT",
          reason,
          sourceRef: ref,
          idempotencyKey: ref,
        })
      ).data;
    },
    onSuccess: (_data, variables) => {
      invalidateStockViews();
      setAdjustForms((current) => ({ ...current, [variables.ingredientId]: { quantity: "", reason: "" } }));
      setAdjustErrors((current) => ({ ...current, [variables.ingredientId]: "" }));
    },
    onError: (error, variables) => {
      setAdjustErrors((current) => ({ ...current, [variables.ingredientId]: apiError(error) }));
    },
  });

  function handleAdjust(ingredientId: string) {
    const form = adjustForms[ingredientId] ?? { quantity: "", reason: "" };
    const quantity = Number(form.quantity);
    if (!Number.isFinite(quantity) || quantity === 0 || !form.reason.trim()) {
      setAdjustErrors((current) => ({
        ...current,
        [ingredientId]: t("api.errors.validationFailed"),
      }));
      return;
    }

    setAdjustErrors((current) => ({ ...current, [ingredientId]: "" }));
    adjust.mutate({ ingredientId, quantity, reason: form.reason.trim() });
  }

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as (typeof tabs)[number])}
      variant="secondary"
      align="start"
      className="mx-auto w-full max-w-[var(--layout-content-max-width)] gap-5"
    >
      <div className="page-header">
        <h1 className="page-title">{t("inventory.title")}</h1>
        <TabsList label={t("inventory.title")}>
          {tabs.map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(`inventory.sections.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      <TabsContent value="ingredients" className="space-y-4">
        <div className="toolbar">
          <Button
            type="button"
            onClick={() => setShowIngredient(true)}
            disabled={!canManage}
            className="text-xs sm:text-sm"
          >
            <Plus size={16} aria-hidden="true" /> {t("inventory.actions.addIngredient")}
          </Button>
        </div>
        {!canManage && (
          <Alert tone="warning" title={t("api.errors.forbidden")} className="px-3 py-2" />
        )}
        {ingredientError && (
          <Alert tone="danger" title={ingredientError} className="px-3 py-2" />
        )}
        {ingredientsQuery.isLoading ? <LoadingState label={t("common.states.loading")} /> : null}
        {ingredientsQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {ingredients.map((ingredient) => (
            <article key={ingredient.id} className="card space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="truncate text-sm font-semibold text-foreground">{ingredient.name}</h2>
                <Badge tone="info">{ingredient.unit}</Badge>
              </div>
              <div className="divider" />
              <dl className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="eyebrow">{t("common.labels.minStock")}</dt>
                  <dd className="mt-1 text-sm font-medium tabular-nums text-foreground">{ingredient.minStock}</dd>
                </div>
                <div>
                  <dt className="eyebrow">{t("inventory.fields.costPerUnit")}</dt>
                  <dd className="mt-1 text-sm font-medium tabular-nums text-foreground">
                    {money(Number(ingredient.costPerUnit || 0))}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
          {!ingredientsQuery.isLoading && !ingredientsQuery.isError && !ingredients.length ? (
            <EmptyState label={t("common.states.empty")} className="sm:col-span-2 xl:col-span-3" />
          ) : null}
        </div>
        {showIngredient && (
          <div className="modal-backdrop">
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ingredient-title">
              <div className="border-b border-line pb-4">
                <h2 id="ingredient-title" className="text-base font-semibold text-foreground">
                  {t("inventory.actions.addIngredient")}
                </h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("common.labels.name")} htmlFor="ingredient-name" className="sm:col-span-2">
                  <Input
                    id="ingredient-name"
                    placeholder={t("common.labels.name")}
                    aria-label={t("common.labels.name")}
                    value={ingredientForm.name}
                    onChange={(event) =>
                      setIngredientForm({ ...ingredientForm, name: event.target.value })
                    }
                  />
                </Field>
                <Field label={t("inventory.fields.unit")} htmlFor="ingredient-unit">
                  <Input
                    id="ingredient-unit"
                    placeholder={t("inventory.fields.unit")}
                    aria-label={t("inventory.fields.unit")}
                    value={ingredientForm.unit}
                    onChange={(event) =>
                      setIngredientForm({ ...ingredientForm, unit: event.target.value })
                    }
                  />
                </Field>
                <Field label={t("common.labels.minStock")} htmlFor="ingredient-min-stock">
                  <Input
                    id="ingredient-min-stock"
                    className="tabular-nums"
                    type="number"
                    placeholder={t("common.labels.minStock")}
                    aria-label={t("common.labels.minStock")}
                    value={ingredientForm.minStock}
                    onChange={(event) =>
                      setIngredientForm({
                        ...ingredientForm,
                        minStock: Number(event.target.value),
                      })
                    }
                  />
                </Field>
                <Field label={t("inventory.fields.costPerUnit")} htmlFor="ingredient-cost" className="sm:col-span-2">
                  <Input
                    id="ingredient-cost"
                    className="tabular-nums"
                    type="number"
                    placeholder={t("inventory.fields.costPerUnit")}
                    aria-label={t("inventory.fields.costPerUnit")}
                    value={ingredientForm.costPerUnit}
                    onChange={(event) =>
                      setIngredientForm({
                        ...ingredientForm,
                        costPerUnit: Number(event.target.value),
                      })
                    }
                  />
                </Field>
              </div>
              <div className="toolbar mt-5 border-t border-line pt-4">
                <Button type="button" variant="outline" onClick={() => setShowIngredient(false)} className="flex-1">
                  {t("common.actions.cancel")}
                </Button>
                <Button
                  type="button"
                  onClick={() => saveIngredient.mutate()}
                  disabled={!canManage || !ingredientForm.name || !ingredientForm.unit || saveIngredient.isPending}
                  className="flex-1"
                >
                  {t("common.actions.save")}
                </Button>
              </div>
            </div>
          </div>
        )}
      </TabsContent>

      <TabsContent value="batches">
        <IngredientBatchPanel
          branchId={branchId}
          canManage={canManage}
          ingredients={ingredients}
          suppliers={suppliers}
          purchaseOrders={purchaseOrders}
          loading={ingredientsQuery.isLoading || suppliersQuery.isLoading || purchaseOrdersQuery.isLoading}
          error={ingredientsQuery.isError || suppliersQuery.isError || purchaseOrdersQuery.isError}
        />
      </TabsContent>

      <TabsContent value="stock" className="space-y-4">
        {!canManage && (
          <Alert tone="warning" title={t("api.errors.forbidden")} className="px-3 py-2" />
        )}
        <LowStockAlerts
          ingredients={ingredients}
          inventory={inventory}
          alerts={reorderAlerts}
          loading={
            inventoryQuery.isLoading || ingredientsQuery.isLoading || reorderAlertsQuery.isLoading
          }
          error={inventoryQuery.isError || ingredientsQuery.isError || reorderAlertsQuery.isError}
        />
        {inventoryQuery.isLoading ? <LoadingState label={t("common.states.loading")} /> : null}
        {inventoryQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {inventory.map((item) => {
            const form = adjustForms[item.ingredientId] ?? { quantity: "", reason: "" };
            const error = adjustErrors[item.ingredientId];
            return (
              <article key={item.id ?? item.ingredientId} className="card space-y-3 p-4">
                <h2 className="truncate text-sm font-semibold text-foreground">{item.ingredient?.name}</h2>
                <p className="text-sm font-medium tabular-nums text-foreground">
                  {t("inventory.fields.stock", {
                    quantity: toDecimalNumber(item.quantity),
                    unit: item.ingredient?.unit || "",
                  })}
                </p>
                <div className="space-y-2 border-t border-line pt-3">
                  <label className="block">
                    <span className="field-label">{t("inventory.fields.adjustQuantity")}</span>
                    <input
                      type="number"
                      step="any"
                      className="table-input w-full tabular-nums"
                      placeholder={t("inventory.fields.adjustQuantity")}
                      aria-label={`${t("inventory.fields.adjustQuantity")} ${
                        item.ingredient?.name ?? item.ingredientId
                      }`}
                      value={form.quantity}
                      disabled={!canManage}
                      onChange={(event) =>
                        setAdjustForms((current) => ({
                          ...current,
                          [item.ingredientId]: {
                            ...(current[item.ingredientId] ?? { quantity: "", reason: "" }),
                            quantity: event.target.value,
                          },
                        }))
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          handleAdjust(item.ingredientId);
                        }
                      }}
                    />
                  </label>
                  <label className="block">
                    <span className="field-label">{t("business.common.reason")}</span>
                    <input
                      type="text"
                      maxLength={500}
                      className="control-input w-full min-w-0"
                      placeholder={t("business.common.reason")}
                      aria-label={`${t("business.common.reason")} ${
                        item.ingredient?.name ?? item.ingredientId
                      }`}
                      value={form.reason}
                      disabled={!canManage}
                      onChange={(event) =>
                        setAdjustForms((current) => ({
                          ...current,
                          [item.ingredientId]: {
                            ...(current[item.ingredientId] ?? { quantity: "", reason: "" }),
                            reason: event.target.value,
                          },
                        }))
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          handleAdjust(item.ingredientId);
                        }
                      }}
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleAdjust(item.ingredientId)}
                    disabled={!canManage || adjust.isPending}
                  >
                    {t("common.actions.adjust")}
                  </Button>
                  {error && <Alert tone="danger" title={error} className="px-3 py-2" />}
                </div>
              </article>
            );
          })}
          {!inventoryQuery.isLoading && !inventoryQuery.isError && !inventory.length ? (
            <EmptyState label={t("common.states.empty")} className="sm:col-span-2 xl:col-span-3" />
          ) : null}
        </div>
      </TabsContent>

      <TabsContent value="suppliers" className="space-y-4">
        <SupplierPerformanceSummary
          orders={purchaseOrders}
          suppliers={suppliers}
          loading={purchaseOrdersQuery.isLoading}
          error={purchaseOrdersQuery.isError}
        />
        {suppliersQuery.isLoading ? <LoadingState label={t("common.states.loading")} /> : null}
        {suppliersQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {suppliers.map((supplier) => (
            <article key={supplier.id} className="card space-y-2 p-4">
              <h2 className="truncate text-sm font-semibold text-foreground">{supplier.name}</h2>
              <div className="divider" />
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="eyebrow">{t("common.labels.contact")}</dt>
                  <dd className="truncate text-right text-foreground">{supplier.contact}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="eyebrow">{t("common.labels.phone")}</dt>
                  <dd className="tabular-nums text-foreground">{supplier.phone}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="eyebrow">{t("common.labels.email")}</dt>
                  <dd className="truncate text-right text-foreground">{supplier.email}</dd>
                </div>
              </dl>
            </article>
          ))}
          {!suppliersQuery.isLoading && !suppliersQuery.isError && !suppliers.length ? (
            <EmptyState label={t("common.states.empty")} className="sm:col-span-2 xl:col-span-3" />
          ) : null}
        </div>
      </TabsContent>

      <TabsContent value="purchaseOrders">
        <PurchaseOrderReceivePanel
          orders={purchaseOrders}
          branchId={branchId}
          canManage={canManage}
          loading={purchaseOrdersQuery.isLoading}
          error={purchaseOrdersQuery.isError}
        />
      </TabsContent>
    </Tabs>
  );
}
