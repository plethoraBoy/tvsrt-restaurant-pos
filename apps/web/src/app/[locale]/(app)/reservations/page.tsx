"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, TextArea, type DataTableColumn, useToast } from "@restaurant-pos/ui";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { fetchFloors } from "@/lib/tables/api";
import { useDateTime } from "@/lib/format";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuthStore } from "@/store/authStore";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { BusinessDialog } from "@/components/business/BusinessDialog";
import { BusinessPageHeader } from "@/components/business/BusinessPageHeader";
import { StatusBadge } from "@/components/business/StatusBadge";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import {
  buildReservationPayload,
  toDateTimeLocal,
  type ReservationFormValues,
  type ReservationPayload,
} from "@/components/business/forms";
import type { DiningTableRecord, ReservationRecord } from "@/components/business/types";

const emptyForm: ReservationFormValues = {
  customerName: "",
  phone: "",
  partySize: "2",
  time: "",
  tableId: "",
  status: "BOOKED",
  notes: "",
};

export default function ReservationsPage() {
  const t = useTranslations("business");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const apiError = useApiErrorMessage();
  const dateTime = useDateTime();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const { toast } = useToast();
  const branchId = useAuthStore((state) => state.user?.branchId);
  const canView = can("reservations.view");
  const canCreate = can("reservations.create");
  const canUpdate = can("reservations.update");
  const canDelete = can("reservations.delete");

  const [show, setShow] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ReservationRecord | null>(null);
  const [editing, setEditing] = useState<ReservationRecord | null>(null);
  const [form, setForm] = useState<ReservationFormValues>(emptyForm);
  const [error, setError] = useState("");

  const reservationsQuery = useQuery({
    queryKey: ["reservations"],
    queryFn: async () => (await api.get<ReservationRecord[]>("/reservations")).data,
    enabled: canView,
  });
  const tablesQuery = useQuery({
    queryKey: queryKeys.tables.floors(branchId),
    queryFn: () => fetchFloors(branchId),
    select: (floors) => floors.flatMap((floor) => floor.tables ?? []) as DiningTableRecord[],
    enabled: canView,
    ...queryOptionsFor("tables"),
    retry: false,
  });

  const reservations = reservationsQuery.data ?? [];
  const tables = tablesQuery.data ?? [];

  const save = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: ReservationPayload }) => {
      if (id) return (await api.put<ReservationRecord>(`/reservations/${id}`, payload)).data;
      return (await api.post<ReservationRecord>("/reservations", payload)).data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["reservations"] });
      toast({ title: common("states.success"), tone: "success" });
      setShow(false);
      setEditing(null);
      setForm(emptyForm);
      setError("");
    },
    onError: (mutationError) => {
      const message = apiError(mutationError);
      setError(message);
      toast({ title: message, tone: "error" });
    },
  });

  const changeStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      (await api.put<ReservationRecord>(`/reservations/${id}`, { status })).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["reservations"] });
      toast({ title: common("states.success"), tone: "success" });
      setError("");
    },
    onError: (mutationError) => {
      const message = apiError(mutationError);
      setError(message);
      toast({ title: message, tone: "error" });
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/reservations/${id}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["reservations"] });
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

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, time: toDateTimeLocal(new Date()) });
    setError("");
    setShow(true);
  };

  const openEdit = (reservation: ReservationRecord) => {
    setEditing(reservation);
    setForm({
      customerName: reservation.customerName,
      phone: reservation.phone ?? "",
      partySize: String(reservation.partySize),
      time: toDateTimeLocal(reservation.time),
      tableId: reservation.tableId ?? "",
      status: reservation.status,
      notes: reservation.notes ?? "",
    });
    setError("");
    setShow(true);
  };

  const submit = () => {
    const result = buildReservationPayload(form);
    if (!result.ok) {
      setError(common("states.error"));
      return;
    }
    save.mutate({ id: editing?.id, payload: result.payload });
  };

  const statusLabel = (status: string) => {
    const key = status.toUpperCase();
    if (key === "BOOKED") return t("reservations.booked");
    if (key === "SEATED") return t("reservations.seated");
    if (key === "CANCELLED" || key === "CANCELED") return t("reservations.cancelled");
    if (key === "COMPLETED") return t("reservations.completed");
    return status;
  };

  if (!canView) {
    return (
      <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
        <BusinessPageHeader title={nav("reservations")} subtitle={t("reservations.subtitle")} />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  const columns: DataTableColumn<ReservationRecord>[] = [
    {
      id: "customer",
      header: t("common.customer"),
      cell: (reservation) => (
        <div className="min-w-0">
          <div className="font-medium text-foreground">{reservation.customerName}</div>
          <div className="text-xs text-muted">{reservation.phone || "—"}</div>
        </div>
      ),
      value: (reservation) => `${reservation.customerName} ${reservation.phone ?? ""}`,
      sortable: true,
    },
    {
      id: "time",
      header: t("common.time"),
      cell: (reservation) => dateTime(reservation.time),
      value: (reservation) => reservation.time,
      sortable: true,
    },
    {
      id: "party",
      header: t("common.partySize"),
      cell: (reservation) => <span className="tabular-nums">{reservation.partySize}</span>,
      value: (reservation) => reservation.partySize,
      sortable: true,
    },
    {
      id: "table",
      header: t("common.table"),
      cell: (reservation) => reservation.table?.number ?? reservation.tableId ?? "—",
      value: (reservation) => reservation.table?.number ?? reservation.tableId ?? "",
      sortable: true,
    },
    {
      id: "status",
      header: t("common.status"),
      cell: (reservation) => (
        <StatusBadge status={reservation.status} label={statusLabel(reservation.status)} />
      ),
      value: (reservation) => statusLabel(reservation.status),
      sortable: true,
    },
    ...(canUpdate || canDelete
      ? ([
          {
            id: "actions",
            header: common("actions.edit"),
            align: "right",
            cell: (reservation: ReservationRecord) => (
              <div className="flex flex-wrap justify-end gap-2">
                {canUpdate ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => changeStatus.mutate({ id: reservation.id, status: "SEATED" })}
                    >
                      {t("reservations.seated")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`${common("actions.edit")} ${reservation.customerName}`}
                      onClick={() => openEdit(reservation)}
                    >
                      <Pencil size={14} aria-hidden /> {common("actions.edit")}
                    </Button>
                  </>
                ) : null}
                {canDelete ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="danger-soft"
                    aria-label={`${common("actions.delete")} ${reservation.customerName}`}
                    onClick={() => setPendingDelete(reservation)}
                  >
                    <Trash2 size={14} aria-hidden /> {common("actions.delete")}
                  </Button>
                ) : null}
              </div>
            ),
          },
        ] satisfies DataTableColumn<ReservationRecord>[])
      : []),
  ];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <BusinessPageHeader
        title={nav("reservations")}
        subtitle={t("reservations.subtitle")}
        actions={
          canCreate ? (
            <Button type="button" onClick={openCreate}>
              <Plus size={16} aria-hidden /> {common("actions.add")}
            </Button>
          ) : null
        }
      />

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("reservations.title")}</h2>
          <span className="text-xs text-muted tabular-nums">{reservations.length}</span>
        </div>
        <div className="panel-body space-y-3">
          {reservationsQuery.isLoading ? <LoadingState label={common("states.loading")} /> : null}
          {reservationsQuery.isError ? <ErrorState label={common("states.error")} /> : null}
          {error ? <ErrorState label={error} /> : null}
          {!reservationsQuery.isLoading && !reservationsQuery.isError ? (
            reservations.length ? (
              <DataTable<ReservationRecord>
                data={reservations}
                columns={columns}
                getRowId={(reservation) => reservation.id}
                ariaLabel={nav("reservations")}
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
        title={t("reservations.title")}
        closeLabel={common("actions.close")}
        cancelLabel={common("actions.cancel")}
        confirmLabel={common("actions.save")}
        onConfirm={submit}
        confirmDisabled={save.isPending}
      >
        <Field label={t("common.customer")} htmlFor="reservation-customer">
          <Input
            id="reservation-customer"
            value={form.customerName}
            onChange={(event) => setForm({ ...form, customerName: event.target.value })}
          />
        </Field>
        <Field label={t("common.phone")} htmlFor="reservation-phone">
          <Input
            id="reservation-phone"
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
          />
        </Field>
        <Field label={t("common.partySize")} htmlFor="reservation-party">
          <Input
            id="reservation-party"
            type="number"
            min={1}
            value={form.partySize}
            onChange={(event) => setForm({ ...form, partySize: event.target.value })}
          />
        </Field>
        <Field label={t("common.time")} htmlFor="reservation-time">
          <Input
            id="reservation-time"
            type="datetime-local"
            value={form.time}
            onChange={(event) => setForm({ ...form, time: event.target.value })}
          />
        </Field>
        <Field label={t("common.table")} htmlFor="reservation-table">
          <select
            id="reservation-table"
            className="control-input w-full min-w-0"
            value={form.tableId}
            onChange={(event) => setForm({ ...form, tableId: event.target.value })}
          >
            <option value="">{common("actions.select")}</option>
            {tables.map((table) => (
              <option key={table.id} value={table.id}>{table.number}</option>
            ))}
          </select>
        </Field>
        <Field label={t("common.status")} htmlFor="reservation-status">
          <select
            id="reservation-status"
            className="control-input w-full min-w-0"
            value={form.status}
            onChange={(event) => setForm({ ...form, status: event.target.value })}
          >
            <option value="BOOKED">{t("reservations.booked")}</option>
            <option value="SEATED">{t("reservations.seated")}</option>
            <option value="COMPLETED">{t("reservations.completed")}</option>
            <option value="CANCELLED">{t("reservations.cancelled")}</option>
          </select>
        </Field>
        <Field label={t("common.notes")} htmlFor="reservation-notes">
          <TextArea
            id="reservation-notes"
            value={form.notes}
            onChange={(event) => setForm({ ...form, notes: event.target.value })}
          />
        </Field>
        {error ? <p role="alert" className="field-help text-danger">{error}</p> : null}
      </BusinessDialog>

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
        onConfirm={() => (pendingDelete ? remove.mutateAsync(pendingDelete.id) : undefined)}
        title={`${common("actions.delete")} ${pendingDelete?.customerName ?? ""}?`}
        recordName={pendingDelete?.customerName ?? "—"}
        recordId={pendingDelete?.id ?? "—"}
        module={nav("reservations")}
        level="warning"
        confirmLabel={common("actions.delete")}
        cancelLabel={common("actions.cancel")}
        closeLabel={common("actions.close")}
        loading={remove.isPending}
      />
    </div>
  );
}
