"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useDateTime, useMoney } from "@/lib/format";
import { usePermissions } from "@/hooks/usePermissions";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { BusinessDialog } from "@/components/business/BusinessDialog";
import { BusinessPageHeader } from "@/components/business/BusinessPageHeader";
import { StatusBadge } from "@/components/business/StatusBadge";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import {
  buildPurchaseOrderPayload,
  type PurchaseOrderDraftItem,
  type PurchaseOrderFormValues,
  type PurchaseOrderPayload,
} from "@/components/business/forms";
import type {
  BranchRecord,
  IngredientRecord,
  PurchaseOrderRecord,
  SupplierRecord,
} from "@/components/business/types";

const emptyItem = (): PurchaseOrderDraftItem => ({ ingredientId: "", quantity: "1", unitCost: "0" });

export default function PurchaseOrdersPage() {
  const t = useTranslations("business");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const apiError = useApiErrorMessage();
  const money = useMoney();
  const dateTime = useDateTime();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canManage = can("inventory.manage");

  const [show, setShow] = useState(false);
  const [form, setForm] = useState<PurchaseOrderFormValues>({
    supplierId: "",
    branchId: "",
    status: "DRAFT",
    items: [emptyItem()],
  });
  const [error, setError] = useState("");

  const suppliersQuery = useQuery({
    queryKey: queryKeys.inventory.suppliers(),
    queryFn: async () => (await api.get<SupplierRecord[]>("/ingredients/suppliers")).data,
    enabled: canManage,
    ...queryOptionsFor("inventory"),
  });
  const ingredientsQuery = useQuery({
    queryKey: queryKeys.inventory.ingredients(),
    queryFn: async () => (await api.get<IngredientRecord[]>("/ingredients")).data,
    enabled: canManage,
    ...queryOptionsFor("inventory"),
  });
  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchRecord[]>("/branches")).data,
    enabled: canManage,
  });
  const ordersQuery = useQuery({
    queryKey: queryKeys.inventory.purchaseOrders(),
    queryFn: async () => (await api.get<PurchaseOrderRecord[]>("/ingredients/purchase-orders")).data,
    enabled: canManage,
    ...queryOptionsFor("inventory"),
  });

  const suppliers = suppliersQuery.data ?? [];
  const ingredients = ingredientsQuery.data ?? [];
  const branches = branchesQuery.data ?? [];
  const purchaseOrders = ordersQuery.data ?? [];
  const isLoading =
    suppliersQuery.isLoading || ingredientsQuery.isLoading || branchesQuery.isLoading || ordersQuery.isLoading;
  const isError =
    suppliersQuery.isError || ingredientsQuery.isError || branchesQuery.isError || ordersQuery.isError;

  const create = useMutation({
    mutationFn: async (payload: PurchaseOrderPayload) =>
      (await api.post<PurchaseOrderRecord>("/ingredients/purchase-orders", payload)).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all() });
      setShow(false);
      setForm({ supplierId: "", branchId: "", status: "DRAFT", items: [emptyItem()] });
      setError("");
    },
    onError: (mutationError) => setError(apiError(mutationError)),
  });

  const updateItem = (index: number, field: keyof PurchaseOrderDraftItem, value: string) =>
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item,
      ),
    }));

  const submit = () => {
    const result = buildPurchaseOrderPayload(form);
    if (!result.ok) {
      setError(common("states.error"));
      return;
    }
    create.mutate(result.payload);
  };

  if (!canManage) {
    return (
      <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
        <BusinessPageHeader title={nav("purchaseOrderManagement")} />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  const columns: DataTableColumn<PurchaseOrderRecord>[] = [
    {
      id: "order",
      header: t("common.order"),
      cell: (order) => (
        <div className="min-w-0">
          <div className="font-medium text-foreground">{order.id.slice(0, 8)}</div>
          <div className="text-xs text-muted">{order.supplier?.name ?? order.supplierId}</div>
        </div>
      ),
      value: (order) => `${order.id} ${order.supplier?.name ?? ""}`,
      sortable: true,
    },
    {
      id: "branch",
      header: t("common.branch"),
      cell: (order) => branches.find((branch) => branch.id === order.branchId)?.name ?? order.branchId,
      value: (order) => branches.find((branch) => branch.id === order.branchId)?.name ?? order.branchId,
      sortable: true,
    },
    {
      id: "items",
      header: t("common.quantity"),
      cell: (order) => (order.items ?? []).length,
      value: (order) => (order.items ?? []).length,
    },
    {
      id: "total",
      header: t("common.cost"),
      cell: (order) => <span className="tabular-nums">{money(Number(order.total || 0))}</span>,
      value: (order) => Number(order.total || 0),
      sortable: true,
    },
    {
      id: "status",
      header: t("common.status"),
      cell: (order) => <StatusBadge status={order.status} label={order.status} />,
      value: (order) => order.status,
      sortable: true,
    },
    {
      id: "createdAt",
      header: t("common.createdAt"),
      cell: (order) => (order.createdAt ? dateTime(order.createdAt) : "—"),
      value: (order) => order.createdAt ?? "",
      sortable: true,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <BusinessPageHeader
        title={nav("purchaseOrderManagement")}
        actions={
          <Button
            type="button"
            onClick={() => {
              setForm({
                supplierId: suppliers[0]?.id ?? "",
                branchId: branches[0]?.id ?? "",
                status: "DRAFT",
                items: [emptyItem()],
              });
              setError("");
              setShow(true);
            }}
          >
            <Plus size={16} aria-hidden /> {common("actions.add")}
          </Button>
        }
      />

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{nav("purchaseOrderManagement")}</h2>
          <span className="text-xs text-muted tabular-nums">{purchaseOrders.length}</span>
        </div>
        <div className="panel-body space-y-3">
          {isLoading ? <LoadingState label={common("states.loading")} /> : null}
          {isError ? <ErrorState label={common("states.error")} /> : null}
          {error ? <ErrorState label={error} /> : null}
          {!isLoading && !isError ? (
            purchaseOrders.length ? (
              <DataTable<PurchaseOrderRecord>
                data={purchaseOrders}
                columns={columns}
                getRowId={(order) => order.id}
                ariaLabel={nav("purchaseOrderManagement")}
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

      <BusinessDialog
        open={show}
        onOpenChange={setShow}
        title={nav("purchaseOrderManagement")}
        closeLabel={common("actions.close")}
        cancelLabel={common("actions.cancel")}
        confirmLabel={common("actions.save")}
        onConfirm={submit}
        confirmDisabled={create.isPending}
      >
        <Field label={t("common.supplier")} htmlFor="po-supplier">
          <select
            id="po-supplier"
            className="control-input w-full min-w-0"
            value={form.supplierId}
            onChange={(event) => setForm({ ...form, supplierId: event.target.value })}
          >
            <option value="">{common("actions.select")}</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
            ))}
          </select>
        </Field>
        <Field label={t("common.branch")} htmlFor="po-branch">
          <select
            id="po-branch"
            className="control-input w-full min-w-0"
            value={form.branchId}
            onChange={(event) => setForm({ ...form, branchId: event.target.value })}
          >
            <option value="">{common("actions.select")}</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>{branch.name}</option>
            ))}
          </select>
        </Field>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="field-label">{t("common.ingredient")}</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setForm((current) => ({ ...current, items: [...current.items, emptyItem()] }))}
            >
              <Plus size={14} aria-hidden /> {common("actions.add")}
            </Button>
          </div>
          {form.items.map((item, index) => (
            <div key={index} className="grid gap-2 rounded-[var(--radius-md)] border border-line p-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
              <select
                className="control-input w-full min-w-0"
                aria-label={`${t("common.ingredient")} ${index + 1}`}
                value={item.ingredientId}
                onChange={(event) => updateItem(index, "ingredientId", event.target.value)}
              >
                <option value="">{common("actions.select")}</option>
                {ingredients.map((ingredient) => (
                  <option key={ingredient.id} value={ingredient.id}>{ingredient.name}</option>
                ))}
              </select>
              <Input
                type="number"
                min={0}
                step="any"
                aria-label={`${t("common.quantity")} ${index + 1}`}
                value={item.quantity}
                onChange={(event) => updateItem(index, "quantity", event.target.value)}
              />
              <Input
                type="number"
                min={0}
                step="any"
                aria-label={`${t("common.unitCost")} ${index + 1}`}
                value={item.unitCost}
                onChange={(event) => updateItem(index, "unitCost", event.target.value)}
              />
              <Button
                type="button"
                size="icon"
                variant="danger-soft"
                aria-label={`${common("actions.delete")} ${index + 1}`}
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    items: current.items.filter((_, itemIndex) => itemIndex !== index),
                  }))
                }
              >
                <Trash2 size={14} aria-hidden />
              </Button>
            </div>
          ))}
        </div>
        {error ? <p role="alert" className="field-help text-danger">{error}</p> : null}
      </BusinessDialog>
    </div>
  );
}
