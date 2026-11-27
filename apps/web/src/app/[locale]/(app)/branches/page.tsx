"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, type DataTableColumn, useToast } from "@restaurant-pos/ui";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import api from "@/lib/api";
import { usePermissions } from "@/hooks/usePermissions";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { BusinessDialog } from "@/components/business/BusinessDialog";
import { BusinessPageHeader } from "@/components/business/BusinessPageHeader";
import { StatusBadge } from "@/components/business/StatusBadge";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { buildBranchPayload, type BranchFormValues, type BranchPayload } from "@/components/business/forms";
import type { BranchRecord } from "@/components/business/types";

const emptyForm: BranchFormValues = {
  name: "",
  code: "",
  address: "",
  phone: "",
  restaurantId: "",
};

export default function BranchesPage() {
  const t = useTranslations("business");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const { toast } = useToast();
  const canView = can("branches.view");
  const canManage = can("branches.manage");

  const [show, setShow] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BranchRecord | null>(null);
  const [editing, setEditing] = useState<BranchRecord | null>(null);
  const [form, setForm] = useState<BranchFormValues>(emptyForm);
  const [error, setError] = useState("");

  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchRecord[]>("/branches")).data,
    enabled: canView,
  });
  const branches = branchesQuery.data ?? [];

  const restaurantOptions = useMemo(() => {
    const options = new Map<string, string>();
    (branchesQuery.data ?? []).forEach((branch) => {
      if (branch.restaurant?.id) options.set(branch.restaurant.id, branch.restaurant.name);
    });
    return [...options.entries()].map(([id, label]) => ({ id, label }));
  }, [branchesQuery.data]);

  const save = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: BranchPayload }) => {
      if (id) return (await api.put<BranchRecord>(`/branches/${id}`, payload)).data;
      return (await api.post<BranchRecord>("/branches", payload)).data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["branches"] });
      toast({ title: common("states.success"), tone: "success" });
      setShow(false);
      setEditing(null);
      setError("");
      setForm(emptyForm);
    },
    onError: (mutationError) => {
      const message = apiError(mutationError);
      setError(message);
      toast({ title: message, tone: "error" });
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/branches/${id}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["branches"] });
      toast({ title: common("states.success"), tone: "success" });
      setError("");
      setPendingDelete(null);
    },
    onError: (mutationError) => {
      const message = apiError(mutationError);
      setError(message);
      toast({ title: message, tone: "error" });
    },
  });

  const updateField = (field: keyof BranchFormValues, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      restaurantId: branches[0]?.restaurantId ?? restaurantOptions[0]?.id ?? "",
    });
    setError("");
    setShow(true);
  };

  const openEdit = (branch: BranchRecord) => {
    setEditing(branch);
    setForm({
      name: branch.name,
      code: branch.code,
      address: branch.address ?? "",
      phone: branch.phone ?? "",
      restaurantId: branch.restaurantId,
    });
    setError("");
    setShow(true);
  };

  const submit = () => {
    const result = buildBranchPayload(form);
    if (!result.ok) {
      setError(common("states.error"));
      return;
    }
    save.mutate({ id: editing?.id, payload: result.payload });
  };

  if (!canView) {
    return (
      <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
        <BusinessPageHeader title={nav("branches")} subtitle={t("branches.subtitle")} />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  const columns: DataTableColumn<BranchRecord>[] = [
    {
      id: "name",
      header: t("common.name"),
      cell: (branch) => (
        <div className="min-w-0">
          <div className="font-medium text-foreground">{branch.name}</div>
          <div className="text-xs text-muted">{t("common.code")}: {branch.code}</div>
          {branch.restaurant?.gstin ? (
            <div className="text-xs text-muted">{t("branches.gstin")}: {branch.restaurant.gstin}</div>
          ) : null}
        </div>
      ),
      value: (branch) => `${branch.name} ${branch.code}`,
      sortable: true,
    },
    {
      id: "restaurant",
      header: t("branches.restaurant"),
      cell: (branch) => branch.restaurant?.name ?? branch.restaurantId,
      value: (branch) => branch.restaurant?.name ?? branch.restaurantId,
      sortable: true,
    },
    {
      id: "contact",
      header: t("common.address"),
      cell: (branch) => (
        <div className="min-w-0 text-sm">
          <div className="truncate text-foreground">{branch.address || "—"}</div>
          <div className="text-xs text-muted">{branch.phone || "—"}</div>
        </div>
      ),
      value: (branch) => `${branch.address ?? ""} ${branch.phone ?? ""}`,
    },
    {
      id: "status",
      header: t("common.status"),
      cell: () => <StatusBadge status="ACTIVE" label={t("common.active")} />,
      value: () => t("common.active"),
    },
    ...(canManage
      ? ([
          {
            id: "actions",
            header: common("actions.edit"),
            align: "right",
            cell: (branch: BranchRecord) => (
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => openEdit(branch)}
                  aria-label={`${common("actions.edit")} ${branch.name}`}
                >
                  <Pencil size={14} aria-hidden /> {common("actions.edit")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger-soft"
                  onClick={() => setPendingDelete(branch)}
                  aria-label={`${common("actions.delete")} ${branch.name}`}
                >
                  <Trash2 size={14} aria-hidden /> {common("actions.delete")}
                </Button>
              </div>
            ),
          },
        ] satisfies DataTableColumn<BranchRecord>[])
      : []),
  ];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <BusinessPageHeader
        title={nav("branches")}
        subtitle={t("branches.subtitle")}
        actions={
          canManage ? (
            <Button type="button" onClick={openCreate}>
              <Plus size={16} aria-hidden /> {common("actions.add")}
            </Button>
          ) : null
        }
      />

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{nav("branches")}</h2>
          <span className="text-xs text-muted tabular-nums">{branches.length}</span>
        </div>
        <div className="panel-body space-y-3">
          {branchesQuery.isLoading ? <LoadingState label={common("states.loading")} /> : null}
          {branchesQuery.isError ? <ErrorState label={common("states.error")} /> : null}
          {error ? <ErrorState label={error} /> : null}
          {!branchesQuery.isLoading && !branchesQuery.isError ? (
            branches.length ? (
              <DataTable<BranchRecord>
                data={branches}
                columns={columns}
                getRowId={(branch) => branch.id}
                ariaLabel={nav("branches")}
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
        title={`${editing ? common("actions.edit") : common("actions.add")} ${nav("branches")}`}
        closeLabel={common("actions.close")}
        cancelLabel={common("actions.cancel")}
        confirmLabel={common("actions.save")}
        onConfirm={submit}
        confirmDisabled={save.isPending}
      >
        <Field label={t("common.name")} htmlFor="branch-name">
          <Input id="branch-name" value={form.name} onChange={(event) => updateField("name", event.target.value)} />
        </Field>
        <Field label={t("common.code")} htmlFor="branch-code">
          <Input id="branch-code" value={form.code} onChange={(event) => updateField("code", event.target.value)} />
        </Field>
        <Field label={t("branches.restaurant")} htmlFor="branch-restaurant">
          <Input
            id="branch-restaurant"
            list="branch-restaurant-options"
            value={form.restaurantId}
            onChange={(event) => updateField("restaurantId", event.target.value)}
          />
          <datalist id="branch-restaurant-options">
            {restaurantOptions.map((option) => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </datalist>
        </Field>
        <Field label={t("common.address")} htmlFor="branch-address">
          <Input id="branch-address" value={form.address} onChange={(event) => updateField("address", event.target.value)} />
        </Field>
        <Field label={t("common.phone")} htmlFor="branch-phone">
          <Input id="branch-phone" value={form.phone} onChange={(event) => updateField("phone", event.target.value)} />
        </Field>
        {error ? <p role="alert" className="field-help text-danger">{error}</p> : null}
      </BusinessDialog>

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
        onConfirm={() => (pendingDelete ? remove.mutateAsync(pendingDelete.id) : undefined)}
        title={`${common("actions.delete")} ${pendingDelete?.name ?? ""}?`}
        recordName={pendingDelete?.name ?? "—"}
        recordId={pendingDelete?.id ?? "—"}
        module={nav("branches")}
        level="critical"
        impactWarning={`${t("branches.subtitle")} ${common("states.error")}`}
        confirmLabel={common("actions.delete")}
        cancelLabel={common("actions.cancel")}
        closeLabel={common("actions.close")}
        loading={remove.isPending}
      />
    </div>
  );
}
