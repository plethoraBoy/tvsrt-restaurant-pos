"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import {
  Button,
  Checkbox,
  Field,
  Input,
  type DataTableColumn,
} from "@restaurant-pos/ui";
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
  buildDiscountPayload,
  normalizeDiscountType,
  type DiscountFormValues,
  type DiscountPayload,
} from "@/components/business/forms";
import type { DiscountRecord } from "@/components/business/types";

const emptyForm: DiscountFormValues = { name: "", type: "PERCENT", value: "", active: true };

function discountTypeLabel(type: string, percent: string, fixed: string): string {
  return normalizeDiscountType(type) === "PERCENT" ? percent : fixed;
}

export default function DiscountsPage() {
  const t = useTranslations("business");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const apiError = useApiErrorMessage();
  const money = useMoney();
  const dateTime = useDateTime();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canView = can("payments.view");
  const canCreate = can("settings.manage");

  const [show, setShow] = useState(false);
  const [form, setForm] = useState<DiscountFormValues>(emptyForm);
  const [error, setError] = useState("");

  const discountsQuery = useQuery({
    queryKey: queryKeys.payments.discounts(),
    queryFn: async () => (await api.get<DiscountRecord[]>("/payments/discounts")).data,
    enabled: canView,
    ...queryOptionsFor("payments"),
  });
  const discounts = discountsQuery.data ?? [];

  const create = useMutation({
    mutationFn: async (payload: DiscountPayload) =>
      (await api.post<DiscountRecord>("/payments/discounts", payload)).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.payments.discounts() });
      setShow(false);
      setForm(emptyForm);
      setError("");
    },
    onError: (mutationError) => setError(apiError(mutationError)),
  });

  const submit = () => {
    const result = buildDiscountPayload(form);
    if (!result.ok) {
      setError(common("states.error"));
      return;
    }
    create.mutate(result.payload);
  };

  if (!canView) {
    return (
      <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
        <BusinessPageHeader title={nav("discounts")} subtitle={t("discounts.subtitle")} />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  const columns: DataTableColumn<DiscountRecord>[] = [
    {
      id: "name",
      header: t("common.name"),
      cell: (discount) => <span className="font-medium text-foreground">{discount.name}</span>,
      value: (discount) => discount.name,
      sortable: true,
    },
    {
      id: "type",
      header: t("common.type"),
      cell: (discount) =>
        discountTypeLabel(
          discount.type,
          t("discounts.typePercent"),
          t("discounts.typeFixed"),
        ),
      value: (discount) => normalizeDiscountType(discount.type),
      sortable: true,
    },
    {
      id: "value",
      header: t("common.value"),
      cell: (discount) =>
        normalizeDiscountType(discount.type) === "PERCENT"
          ? `${Number(discount.value)}%`
          : money(Number(discount.value)),
      value: (discount) => Number(discount.value),
      sortable: true,
    },
    {
      id: "status",
      header: t("common.status"),
      cell: (discount) => (
        <StatusBadge
          status={discount.active ? "ACTIVE" : "INACTIVE"}
          label={discount.active ? t("common.active") : t("common.inactive")}
        />
      ),
      value: (discount) => (discount.active ? t("common.active") : t("common.inactive")),
      sortable: true,
    },
    {
      id: "createdAt",
      header: t("common.createdAt"),
      cell: (discount) => (discount.createdAt ? dateTime(discount.createdAt) : "—"),
      value: (discount) => discount.createdAt ?? "",
      sortable: true,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <BusinessPageHeader
        title={nav("discounts")}
        subtitle={t("discounts.subtitle")}
        actions={
          canCreate ? (
            <Button
              type="button"
              onClick={() => {
                setForm(emptyForm);
                setError("");
                setShow(true);
              }}
            >
              <Plus size={16} aria-hidden /> {common("actions.add")}
            </Button>
          ) : null
        }
      />

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("discounts.title")}</h2>
          <span className="text-xs text-muted tabular-nums">{discounts.length}</span>
        </div>
        <div className="panel-body space-y-3">
          {discountsQuery.isLoading ? <LoadingState label={common("states.loading")} /> : null}
          {discountsQuery.isError ? <ErrorState label={common("states.error")} /> : null}
          {error ? <ErrorState label={error} /> : null}
          {!discountsQuery.isLoading && !discountsQuery.isError ? (
            discounts.length ? (
              <DataTable<DiscountRecord>
                data={discounts}
                columns={columns}
                getRowId={(discount) => discount.id}
                ariaLabel={nav("discounts")}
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
        title={t("discounts.title")}
        closeLabel={common("actions.close")}
        cancelLabel={common("actions.cancel")}
        confirmLabel={common("actions.save")}
        onConfirm={submit}
        confirmDisabled={create.isPending}
      >
        <Field label={t("common.name")} htmlFor="discount-name">
          <Input
            id="discount-name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </Field>
        <Field label={t("common.type")} htmlFor="discount-type">
          <select
            id="discount-type"
            className="control-input w-full min-w-0"
            value={form.type}
            onChange={(event) => setForm({ ...form, type: event.target.value })}
          >
            <option value="PERCENT">{t("discounts.typePercent")}</option>
            <option value="FIXED">{t("discounts.typeFixed")}</option>
          </select>
        </Field>
        <Field label={t("common.value")} htmlFor="discount-value">
          <Input
            id="discount-value"
            type="number"
            min={0}
            max={form.type === "PERCENT" ? 100 : undefined}
            step="any"
            value={form.value}
            onChange={(event) => setForm({ ...form, value: event.target.value })}
          />
        </Field>
        <Checkbox
          label={t("common.active")}
          checked={form.active}
          onCheckedChange={(checked) => setForm({ ...form, active: checked })}
        />
        {error ? <p role="alert" className="field-help text-danger">{error}</p> : null}
      </BusinessDialog>
    </div>
  );
}
