"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Field,
  Input,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableContent,
  TableHeader,
  TableRow,
  useToast,
} from "@restaurant-pos/ui";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import type { IngredientRecord } from "@/lib/inventory/types";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { usePermissions } from "@/hooks/usePermissions";
import {
  buildWasteImpact,
  buildWastePayload,
  EMPTY_WASTE_FILTERS,
  EMPTY_WASTE_FORM,
  matchesWasteFilters,
  normalizeWasteRecords,
  wasteImpactTotal,
  wasteInventoryImpact,
} from "./wasteHelpers";
import { dateText, toText } from "./utils";
import AccessDenied from "./AccessDenied";

interface BranchOption {
  id: string;
  name: string;
}

export default function WastePanel() {
  const t = useTranslations("business");
  const tCommon = useTranslations("common");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canView = can("waste.view");
  const canCreate = can("waste.create");

  const [filters, setFilters] = useState(EMPTY_WASTE_FILTERS);
  const [form, setForm] = useState(EMPTY_WASTE_FORM);

  const queryParams = useMemo(
    () => ({
      ...(filters.branchId ? { branchId: filters.branchId } : {}),
      ...(filters.from ? { from: filters.from } : {}),
      ...(filters.to ? { to: filters.to } : {}),
    }),
    [filters],
  );

  const wasteQuery = useQuery({
    queryKey: queryKeys.inventory.waste(queryParams),
    queryFn: async () => normalizeWasteRecords((await api.get("/waste", { params: queryParams })).data),
    enabled: canView,
    ...queryOptionsFor("inventory"),
  });
  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchOption[]>("/branches")).data,
    enabled: canView,
  });
  const ingredientsQuery = useQuery({
    queryKey: queryKeys.inventory.ingredients(),
    queryFn: async () => (await api.get<IngredientRecord[]>("/ingredients")).data,
    enabled: canView,
    ...queryOptionsFor("inventory"),
  });
  const batchParams = useMemo(
    () => ({
      ...(form.branchId ? { branchId: form.branchId } : {}),
      ...(form.ingredientId ? { ingredientId: form.ingredientId } : {}),
    }),
    [form.branchId, form.ingredientId],
  );
  const batchesQuery = useQuery({
    queryKey: queryKeys.inventory.batches(batchParams),
    queryFn: async () =>
      ((await api.get("/ingredients/batches", { params: batchParams })).data ?? []) as Array<{
        id: string;
        batchCode: string;
      }>,
    enabled: canView && canCreate,
    ...queryOptionsFor("inventory"),
  });

  const records = (wasteQuery.data ?? []).filter((record) => matchesWasteFilters(record, filters));
  const ingredients = ingredientsQuery.data ?? [];
  const branches = branchesQuery.data ?? [];
  const batches = batchesQuery.data ?? [];
  const impactRows = useMemo(() => buildWasteImpact(records), [records]);

  const create = useMutation({
    mutationFn: async () => {
      const payload = buildWastePayload(form);
      if (!payload) throw new Error("Invalid waste form");
      return (await api.post("/waste", payload)).data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all() });
      setForm(EMPTY_WASTE_FORM);
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: () => toast({ title: tCommon("states.error"), tone: "error" }),
  });

  if (!canView) return <AccessDenied />;

  const loading = wasteQuery.isLoading || branchesQuery.isLoading || ingredientsQuery.isLoading;
  const error = wasteQuery.isError || branchesQuery.isError || ingredientsQuery.isError;
  const canSubmit = buildWastePayload(form) !== null;

  return (
    <div className="space-y-4">
      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("waste.record")}</h2>
        </div>
        {canCreate ? (
          <div className="panel-body grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Field label={t("common.branch")} htmlFor="waste-branch">
              <select
                id="waste-branch"
                className="control-input w-full min-w-0"
                value={form.branchId}
                onChange={(event) => setForm({ ...form, branchId: event.target.value })}
              >
                <option value="">{tCommon("actions.selectBranch")}</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("common.ingredient")} htmlFor="waste-ingredient">
              <select
                id="waste-ingredient"
                className="control-input w-full min-w-0"
                value={form.ingredientId}
                onChange={(event) => setForm({ ...form, ingredientId: event.target.value })}
              >
                <option value="">{tCommon("actions.select")}</option>
                {ingredients.map((ingredient) => (
                  <option key={ingredient.id} value={ingredient.id}>
                    {ingredient.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("common.batchCode")} htmlFor="waste-batch">
              <select
                id="waste-batch"
                className="control-input w-full min-w-0"
                value={form.batchId}
                onChange={(event) => setForm({ ...form, batchId: event.target.value })}
              >
                <option value="">{tCommon("all")}</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.batchCode}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("common.quantity")} htmlFor="waste-quantity">
              <Input
                id="waste-quantity"
                type="number"
                className="tabular-nums"
                value={form.quantity}
                placeholder={t("common.quantity")}
                onChange={(event) => setForm({ ...form, quantity: event.target.value })}
              />
            </Field>
            <Field label={t("common.reason")} htmlFor="waste-reason">
              <Input
                id="waste-reason"
                value={form.reason}
                placeholder={t("waste.spoilage")}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            </Field>
            <div className="flex items-end sm:col-span-2 xl:col-span-5">
              <Button
                type="button"
                isPending={create.isPending}
                disabled={!canSubmit}
                onClick={() => create.mutate()}
              >
                {t("waste.record")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="panel-body">
            <EmptyState label={tCommon("states.empty")} />
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("waste.subtitle")}</h2>
        </div>
        <div className="panel-body grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Field label={t("common.branch")} htmlFor="filter-branch">
            <select
              id="filter-branch"
              className="control-input w-full min-w-0"
              value={filters.branchId}
              onChange={(event) => setFilters({ ...filters, branchId: event.target.value })}
            >
              <option value="">{tCommon("labels.allBranches")}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("common.ingredient")} htmlFor="filter-ingredient">
            <select
              id="filter-ingredient"
              className="control-input w-full min-w-0"
              value={filters.ingredientId}
              onChange={(event) => setFilters({ ...filters, ingredientId: event.target.value })}
            >
              <option value="">{tCommon("all")}</option>
              {ingredients.map((ingredient) => (
                <option key={ingredient.id} value={ingredient.id}>
                  {ingredient.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("common.reason")} htmlFor="filter-reason">
            <Input
              id="filter-reason"
              value={filters.reason}
              onChange={(event) => setFilters({ ...filters, reason: event.target.value })}
            />
          </Field>
          <Field label={tCommon("labels.from")} htmlFor="filter-from">
            <Input
              id="filter-from"
              type="date"
              className="tabular-nums"
              value={filters.from}
              onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            />
          </Field>
          <Field label={tCommon("labels.to")} htmlFor="filter-to">
            <Input
              id="filter-to"
              type="date"
              className="tabular-nums"
              value={filters.to}
              onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            />
          </Field>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {impactRows.map((row) => (
          <div key={row.ingredientId} className="stat-card">
            <div className="eyebrow truncate">{row.name}</div>
            <div className="metric-value tabular-nums">{row.quantity.toFixed(2)}</div>
            <div className="field-help">{row.unit || t("common.unit")}</div>
          </div>
        ))}
        <div className="stat-card">
          <div className="eyebrow">{t("waste.spoilage")}</div>
          <div className="metric-value tabular-nums">{wasteImpactTotal(records).toFixed(2)}</div>
        </div>
      </section>

      {loading ? <LoadingState label={tCommon("states.loading")} /> : null}
      {error ? <ErrorState label={tCommon("states.error")} /> : null}
      {!loading && !error && records.length === 0 ? (
        <EmptyState label={tCommon("states.empty")} />
      ) : null}

      {records.length > 0 ? (
        <Table>
          <TableContent>
            <TableHeader>
              <TableRow>
                <TableColumn>{t("common.date")}</TableColumn>
                <TableColumn>{t("common.branch")}</TableColumn>
                <TableColumn>{t("common.ingredient")}</TableColumn>
                <TableColumn>{t("common.batchCode")}</TableColumn>
                <TableColumn className="text-right">{t("common.quantity")}</TableColumn>
                <TableColumn>{t("common.reason")}</TableColumn>
                <TableColumn className="text-right">
                  {tCommon("inventoryImpact")}
                </TableColumn>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((record) => (
                <TableRow key={record.id}>
                  <TableCell className="tabular-nums">{dateText(record.createdAt)}</TableCell>
                  <TableCell>{toText(record.branch?.name) || "—"}</TableCell>
                  <TableCell>
                    {toText(record.ingredient?.name) || toText(record.ingredientId) || "—"}
                  </TableCell>
                  <TableCell>
                    {toText(record.batch?.batchCode ?? record.batch?.code ?? record.batchCode ?? record.batchId) || "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{toText(record.quantity)}</TableCell>
                  <TableCell>
                    <Badge tone="warning">{toText(record.reason) || "—"}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {wasteInventoryImpact(record).toFixed(2)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableContent>
        </Table>
      ) : null}
    </div>
  );
}
