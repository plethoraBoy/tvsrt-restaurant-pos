"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Pencil, Plus } from "lucide-react";
import { Button, Field, Input, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import api from "@/lib/api";
import { useDateTime, useMoney } from "@/lib/format";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuthStore } from "@/store/authStore";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { BusinessDialog } from "@/components/business/BusinessDialog";
import { BusinessPageHeader } from "@/components/business/BusinessPageHeader";
import { StatusBadge } from "@/components/business/StatusBadge";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import {
  buildShiftPayload,
  toDateTimeLocal,
  type ShiftFormValues,
  type ShiftPayload,
} from "@/components/business/forms";
import type { BranchRecord, ShiftRecord, StaffUserRecord } from "@/components/business/types";

const emptyForm: ShiftFormValues = {
  userId: "",
  branchId: "",
  startTime: "",
  endTime: "",
  openingCash: "0",
  closingCash: "",
  status: "OPEN",
};

export default function ShiftsPage() {
  const t = useTranslations("business");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const apiError = useApiErrorMessage();
  const money = useMoney();
  const dateTime = useDateTime();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const currentBranchId = useAuthStore((state) => state.user?.branchId);
  const canView = can("staff.view");
  const canManage = can("staff.manage");

  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<ShiftRecord | null>(null);
  const [form, setForm] = useState<ShiftFormValues>(emptyForm);
  const [error, setError] = useState("");

  const shiftsQuery = useQuery({
    queryKey: ["shifts", currentBranchId],
    queryFn: async () =>
      (
        await api.get<ShiftRecord[]>("/users/shifts", {
          params: currentBranchId ? { branchId: currentBranchId } : undefined,
        })
      ).data,
    enabled: canView,
  });
  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await api.get<StaffUserRecord[]>("/users")).data,
    enabled: canView,
  });
  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchRecord[]>("/branches")).data,
    enabled: canView,
  });

  const shifts = shiftsQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const branches = branchesQuery.data ?? [];
  const isLoading = shiftsQuery.isLoading || usersQuery.isLoading || branchesQuery.isLoading;
  const isError = shiftsQuery.isError || usersQuery.isError || branchesQuery.isError;

  const save = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: ShiftPayload }) => {
      if (id) return (await api.put<ShiftRecord>(`/users/shifts/${id}`, payload)).data;
      return (await api.post<ShiftRecord>("/users/shifts", payload)).data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["shifts"] }),
        queryClient.invalidateQueries({ queryKey: ["users"] }),
      ]);
      setShow(false);
      setEditing(null);
      setForm(emptyForm);
      setError("");
    },
    onError: (mutationError) => setError(apiError(mutationError)),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      userId: users[0]?.id ?? "",
      branchId: currentBranchId ?? branches[0]?.id ?? "",
      startTime: toDateTimeLocal(new Date()),
    });
    setError("");
    setShow(true);
  };

  const openEdit = (shift: ShiftRecord) => {
    setEditing(shift);
    setForm({
      userId: shift.userId,
      branchId: shift.branchId,
      startTime: toDateTimeLocal(shift.startTime),
      endTime: toDateTimeLocal(shift.endTime),
      openingCash: String(Number(shift.openingCash || 0)),
      closingCash: shift.closingCash === null || shift.closingCash === undefined ? "" : String(Number(shift.closingCash)),
      status: shift.status,
    });
    setError("");
    setShow(true);
  };

  const submit = () => {
    const result = buildShiftPayload(form);
    if (!result.ok) {
      setError(common("states.error"));
      return;
    }
    save.mutate({ id: editing?.id, payload: result.payload });
  };

  if (!canView) {
    return (
      <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
        <BusinessPageHeader title={nav("shifts")} subtitle={t("shifts.subtitle")} />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  const columns: DataTableColumn<ShiftRecord>[] = [
    {
      id: "user",
      header: t("common.customer"),
      cell: (shift) => shift.user?.name ?? users.find((user) => user.id === shift.userId)?.name ?? shift.userId,
      value: (shift) => shift.user?.name ?? users.find((user) => user.id === shift.userId)?.name ?? shift.userId,
      sortable: true,
    },
    {
      id: "branch",
      header: t("common.branch"),
      cell: (shift) => shift.branch?.name ?? branches.find((branch) => branch.id === shift.branchId)?.name ?? shift.branchId,
      value: (shift) => shift.branch?.name ?? shift.branchId,
      sortable: true,
    },
    {
      id: "window",
      header: t("common.time"),
      cell: (shift) => (
        <div className="min-w-0 text-xs">
          <div>{t("shifts.start")}: {dateTime(shift.startTime)}</div>
          <div className="text-muted">
            {t("shifts.end")}: {shift.endTime ? dateTime(shift.endTime) : "—"}
          </div>
        </div>
      ),
      value: (shift) => shift.startTime,
      sortable: true,
    },
    {
      id: "cash",
      header: t("common.amount"),
      cell: (shift) => (
        <div className="min-w-0 text-xs tabular-nums">
          <div>{t("shifts.openingCash")}: {money(Number(shift.openingCash || 0))}</div>
          <div className="text-muted">
            {t("shifts.closingCash")}: {shift.closingCash === null || shift.closingCash === undefined ? "—" : money(Number(shift.closingCash))}
          </div>
        </div>
      ),
      value: (shift) => Number(shift.openingCash || 0),
      sortable: true,
    },
    {
      id: "status",
      header: t("common.status"),
      cell: (shift) => <StatusBadge status={shift.status} label={shift.status} />,
      value: (shift) => shift.status,
      sortable: true,
    },
    ...(canManage
      ? ([
          {
            id: "actions",
            header: common("actions.edit"),
            align: "right",
            cell: (shift: ShiftRecord) => (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`${common("actions.edit")} ${shift.id}`}
                onClick={() => openEdit(shift)}
              >
                <Pencil size={14} aria-hidden /> {common("actions.edit")}
              </Button>
            ),
          },
        ] satisfies DataTableColumn<ShiftRecord>[])
      : []),
  ];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <BusinessPageHeader
        title={nav("shifts")}
        subtitle={t("shifts.subtitle")}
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
          <h2 className="section-title">{t("shifts.title")}</h2>
          <span className="text-xs text-muted tabular-nums">{shifts.length}</span>
        </div>
        <div className="panel-body space-y-3">
          {isLoading ? <LoadingState label={common("states.loading")} /> : null}
          {isError ? <ErrorState label={common("states.error")} /> : null}
          {error ? <ErrorState label={error} /> : null}
          {!isLoading && !isError ? (
            shifts.length ? (
              <DataTable<ShiftRecord>
                data={shifts}
                columns={columns}
                getRowId={(shift) => shift.id}
                ariaLabel={nav("shifts")}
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
        title={t("shifts.title")}
        closeLabel={common("actions.close")}
        cancelLabel={common("actions.cancel")}
        confirmLabel={common("actions.save")}
        onConfirm={submit}
        confirmDisabled={save.isPending}
      >
        <Field label={t("common.customer")} htmlFor="shift-user">
          <select
            id="shift-user"
            className="control-input w-full min-w-0"
            value={form.userId}
            onChange={(event) => setForm({ ...form, userId: event.target.value })}
          >
            <option value="">{common("actions.select")}</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>{user.name}</option>
            ))}
          </select>
        </Field>
        <Field label={t("common.branch")} htmlFor="shift-branch">
          <select
            id="shift-branch"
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
        <Field label={t("shifts.start")} htmlFor="shift-start">
          <Input
            id="shift-start"
            type="datetime-local"
            value={form.startTime}
            onChange={(event) => setForm({ ...form, startTime: event.target.value })}
          />
        </Field>
        <Field label={t("shifts.end")} htmlFor="shift-end">
          <Input
            id="shift-end"
            type="datetime-local"
            value={form.endTime}
            onChange={(event) => setForm({ ...form, endTime: event.target.value })}
          />
        </Field>
        <Field label={t("shifts.openingCash")} htmlFor="shift-opening">
          <Input
            id="shift-opening"
            type="number"
            min={0}
            step="any"
            value={form.openingCash}
            onChange={(event) => setForm({ ...form, openingCash: event.target.value })}
          />
        </Field>
        <Field label={t("shifts.closingCash")} htmlFor="shift-closing">
          <Input
            id="shift-closing"
            type="number"
            min={0}
            step="any"
            value={form.closingCash}
            onChange={(event) => setForm({ ...form, closingCash: event.target.value })}
          />
        </Field>
        <Field label={t("common.status")} htmlFor="shift-status">
          <select
            id="shift-status"
            className="control-input w-full min-w-0"
            value={form.status}
            onChange={(event) => setForm({ ...form, status: event.target.value })}
          >
            <option value="OPEN">{t("shifts.status.OPEN")}</option>
            <option value="CLOSED">{t("shifts.status.CLOSED")}</option>
          </select>
        </Field>
        {error ? <p role="alert" className="field-help text-danger">{error}</p> : null}
      </BusinessDialog>
    </div>
  );
}
