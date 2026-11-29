"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import {
  Alert,
  Button,
  Field,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@restaurant-pos/ui";
import {
  DeckEmpty,
  DeckHead,
  DeckMetric,
  DeckPanel,
  DeckStatus,
} from "@/components/deck";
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

  const supplyDesk = (
    <DeckPanel className="deck-span-4" eyebrow="Supply desk" title={t("inventory.sections.suppliers")}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <DeckMetric label={t("inventory.sections.suppliers")} value={suppliers.length} />
          <DeckMetric label={t("inventory.sections.purchaseOrders")} value={purchaseOrders.length} />
        </div>
        <SupplierPerformanceSummary
          orders={purchaseOrders}
          suppliers={suppliers}
          loading={purchaseOrdersQuery.isLoading}
          error={purchaseOrdersQuery.isError}
        />
        <ul className="divide-y divide-line">
          {purchaseOrders.slice(0, 8).map((order) => (
            <li key={order.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0 truncate text-xs">
                {order.supplier?.name ?? order.supplierId ?? order.id}
              </span>
              <DeckStatus
                tone={/receive|complete|fulfilled/i.test(order.status ?? "") ? "ready" : "pending"}
              >
                {order.status ?? "—"}
              </DeckStatus>
            </li>
          ))}
        </ul>
        {!purchaseOrdersQuery.isLoading && !purchaseOrdersQuery.isError && !purchaseOrders.length ? (
          <DeckEmpty title={t("common.states.empty")} />
        ) : null}
      </div>
    </DeckPanel>
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as (typeof tabs)[number])}
      variant="secondary"
      align="start"
      className="deck-wrap"
    >
      <DeckHead
        eyebrow="Stock control room"
        title={t("inventory.title")}
        actions={
          <TabsList label={t("inventory.title")}>
            {tabs.map((value) => (
              <TabsTrigger key={value} value={value}>
                {t(`inventory.sections.${value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        }
      />

      <TabsContent value="ingredients" className="mt-4">
        <div className="deck-grid">
          <DeckPanel
            className="deck-span-8"
            eyebrow="Materials"
            title={t("inventory.actions.addIngredient")}
            actions={
              <Button
                type="button"
                onClick={() => setShowIngredient(true)}
                disabled={!canManage}
                className="text-xs sm:text-sm"
              >
                <Plus size={16} aria-hidden="true" /> {t("inventory.actions.addIngredient")}
              </Button>
            }
            flush
          >
            <div className="space-y-2 px-3 pt-3">
              {!canManage ? (
                <Alert tone="warning" title={t("api.errors.forbidden")} className="px-3 py-2" />
              ) : null}
              {ingredientError ? (
                <Alert tone="danger" title={ingredientError} className="px-3 py-2" />
              ) : null}
              {ingredientsQuery.isLoading ? <LoadingState label={t("common.states.loading")} /> : null}
              {ingredientsQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
            </div>
            <div className="overflow-x-auto">
              <table className="deck-ledger">
                <thead>
                  <tr>
                    <th>{t("common.labels.name")}</th>
                    <th>{t("inventory.fields.unit")}</th>
                    <th className="num">{t("common.labels.minStock")}</th>
                    <th className="num">{t("inventory.fields.costPerUnit")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ingredients.map((ingredient) => (
                    <tr key={ingredient.id}>
                      <td className="font-medium">{ingredient.name}</td>
                      <td>{ingredient.unit}</td>
                      <td className="num">{ingredient.minStock}</td>
                      <td className="num">{money(Number(ingredient.costPerUnit || 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!ingredientsQuery.isLoading && !ingredientsQuery.isError && !ingredients.length ? (
              <div className="p-3">
                <EmptyState label={t("common.states.empty")} />
              </div>
            ) : null}
          </DeckPanel>
          {supplyDesk}
        </div>
      </TabsContent>

      <TabsContent value="batches">
        <DeckPanel flush>
          <IngredientBatchPanel
            branchId={branchId}
            canManage={canManage}
            ingredients={ingredients}
            suppliers={suppliers}
            purchaseOrders={purchaseOrders}
            loading={ingredientsQuery.isLoading || suppliersQuery.isLoading || purchaseOrdersQuery.isLoading}
            error={ingredientsQuery.isError || suppliersQuery.isError || purchaseOrdersQuery.isError}
          />
        </DeckPanel>
      </TabsContent>

      <TabsContent value="stock" className="mt-4">
        <DeckPanel className="mb-3" eyebrow="Attention" title={t("inventory.sections.stock")} flush>
          <div className="space-y-2 p-3">
            {!canManage ? (
              <Alert tone="warning" title={t("api.errors.forbidden")} className="px-3 py-2" />
            ) : null}
            <LowStockAlerts
              ingredients={ingredients}
              inventory={inventory}
              alerts={reorderAlerts}
              loading={
                inventoryQuery.isLoading || ingredientsQuery.isLoading || reorderAlertsQuery.isLoading
              }
              error={inventoryQuery.isError || ingredientsQuery.isError || reorderAlertsQuery.isError}
            />
          </div>
        </DeckPanel>

        <div className="deck-split">
          <DeckPanel eyebrow="On hand" title={t("inventory.sections.stock")} flush>
            {inventoryQuery.isLoading ? <LoadingState label={t("common.states.loading")} /> : null}
            {inventoryQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
            <div className="overflow-x-auto">
              <table className="deck-ledger">
                <thead>
                  <tr>
                    <th>{t("common.labels.name")}</th>
                    <th className="num">{t("inventory.fields.stock")}</th>
                    <th>{t("inventory.fields.adjustQuantity")}</th>
                    <th>{t("business.common.reason")}</th>
                    <th className="num">{t("staff.fields.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.map((item) => {
                    const form = adjustForms[item.ingredientId] ?? { quantity: "", reason: "" };
                    const error = adjustErrors[item.ingredientId];
                    return (
                      <tr key={item.id ?? item.ingredientId}>
                        <td className="font-medium">{item.ingredient?.name}</td>
                        <td className="num">
                          {t("inventory.fields.stock", {
                            quantity: toDecimalNumber(item.quantity),
                            unit: item.ingredient?.unit || "",
                          })}
                        </td>
                        <td>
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
                        </td>
                        <td>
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
                          {error ? <Alert tone="danger" title={error} className="mt-1 px-2 py-1" /> : null}
                        </td>
                        <td className="num">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleAdjust(item.ingredientId)}
                            disabled={!canManage || adjust.isPending}
                          >
                            {t("common.actions.adjust")}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!inventoryQuery.isLoading && !inventoryQuery.isError && !inventory.length ? (
              <div className="p-3">
                <EmptyState label={t("common.states.empty")} />
              </div>
            ) : null}
          </DeckPanel>
          {supplyDesk}
        </div>
      </TabsContent>

      <TabsContent value="suppliers" className="mt-4">
        <div className="deck-grid">
          <DeckPanel eyebrow="Directory" title={t("inventory.sections.suppliers")} flush>
            {suppliersQuery.isLoading ? <LoadingState label={t("common.states.loading")} /> : null}
            {suppliersQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
            <div className="overflow-x-auto">
              <table className="deck-ledger">
                <thead>
                  <tr>
                    <th>{t("common.labels.name")}</th>
                    <th>{t("common.labels.contact")}</th>
                    <th>{t("common.labels.phone")}</th>
                    <th>{t("common.labels.email")}</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((supplier) => (
                    <tr key={supplier.id}>
                      <td className="font-medium">{supplier.name}</td>
                      <td className="truncate">{supplier.contact}</td>
                      <td className="tabular-nums">{supplier.phone}</td>
                      <td className="truncate">{supplier.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!suppliersQuery.isLoading && !suppliersQuery.isError && !suppliers.length ? (
              <div className="p-3">
                <EmptyState label={t("common.states.empty")} />
              </div>
            ) : null}
          </DeckPanel>
          {supplyDesk}
        </div>
      </TabsContent>

      <TabsContent value="purchaseOrders">
        <DeckPanel flush>
          <PurchaseOrderReceivePanel
            orders={purchaseOrders}
            branchId={branchId}
            canManage={canManage}
            loading={purchaseOrdersQuery.isLoading}
            error={purchaseOrdersQuery.isError}
          />
        </DeckPanel>
      </TabsContent>

      {showIngredient ? (
        <div className="deck-drawer-backdrop">
          <div className="deck-sheet" role="dialog" aria-modal="true" aria-labelledby="ingredient-title">
            <div className="border-b border-line pb-4">
              <h2 id="ingredient-title" className="text-base font-semibold">
                {t("inventory.actions.addIngredient")}
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
            <div className="mt-5 flex gap-2 border-t border-line pt-4">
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
      ) : null}
    </Tabs>
  );
}
