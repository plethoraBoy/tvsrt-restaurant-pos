"use client";

import { useState } from "react";
import axios from "axios";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  type DataTableColumn,
  useToast,
} from "@restaurant-pos/ui";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import api from "@/lib/api";
import { useMoney } from "@/lib/format";
import AttendancePanel from "@/components/staff/AttendancePanel";
import StaffPerformanceReport from "@/components/staff/StaffPerformanceReport";
import { DialogActions } from "@/components/common/DialogActions";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { findOpenAttendance } from "@/lib/staff/attendance";
import type { AttendanceRecord, BranchRecord, RoleRecord, StaffUserRecord } from "@/lib/staff/types";
import { useAuthStore } from "@/store/authStore";
import { usePermissions } from "@/hooks/usePermissions";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";

function parseMonthlySalary(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export default function StaffPage() {
  const t = useTranslations();
  const money = useMoney();
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((state) => state.user?.id);
  const { can, isSuperAdmin } = usePermissions();
  const { toast } = useToast();
  const apiError = useApiErrorMessage();
  const [show, setShow] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<StaffUserRecord | null>(null);
  const [editing, setEditing] = useState<StaffUserRecord | null>(null);
  const [passwordError, setPasswordError] = useState("");
  const [salaryError, setSalaryError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [form, setForm] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    monthlySalary: "",
    roleId: "",
    branchId: "",
  });

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await api.get<StaffUserRecord[]>("/users")).data,
  });
  const { data: roles } = useQuery({
    queryKey: ["roles"],
    queryFn: async () => (await api.get<RoleRecord[]>("/users/roles")).data,
  });
  const { data: branches } = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchRecord[]>("/branches")).data,
  });
  const { data: attendance } = useQuery({
    queryKey: ["attendance"],
    queryFn: async () => (await api.get<AttendanceRecord[]>("/users/attendance")).data,
  });

  const save = useMutation({
    mutationFn: async () => {
      const credentials = {
        ...form,
        monthlySalary: parseMonthlySalary(form.monthlySalary) ?? 0,
        username: form.username.trim().toLowerCase() || null,
        email: form.email.trim().toLowerCase(),
      };
      const payload = editing
        ? { ...credentials, password: form.password || undefined }
        : credentials;
      return editing
        ? (await api.put<StaffUserRecord>(`/users/${editing.id}`, payload)).data
        : (await api.post<StaffUserRecord>("/users", payload)).data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      toast({ title: t("common.states.success"), tone: "success" });
      setPasswordError("");
      setSalaryError("");
      setSaveError("");
      setShow(false);
      setEditing(null);
    },
    onError: (error) => {
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: unknown } | undefined)?.message
        : undefined;
      const text =
        typeof message === "string" && message.startsWith("validation.")
          ? t(message)
          : apiError(error);
      setSaveError(text);
      toast({ title: text, tone: "error" });
    },
  });

  const remove = useMutation({
    mutationFn: async (user: StaffUserRecord) => {
      await api.delete(`/users/${user.id}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      toast({ title: t("common.states.success"), tone: "success" });
      setPendingDelete(null);
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: "",
      username: "",
      email: "",
      password: "",
      monthlySalary: "",
      roleId: "",
      branchId: "",
    });
    setPasswordError("");
    setSalaryError("");
    setSaveError("");
    setShow(true);
  };

  const openEdit = (user: StaffUserRecord) => {
    setEditing(user);
    setForm({
      name: user.name,
      username: user.username ?? "",
      email: user.email,
      password: "",
      monthlySalary:
        user.monthlySalary === null || user.monthlySalary === undefined
          ? ""
          : String(user.monthlySalary),
      roleId: user.roleId ?? user.role?.id ?? "",
      branchId: user.branchId ?? user.branch?.id ?? "",
    });
    setPasswordError("");
    setSalaryError("");
    setSaveError("");
    setShow(true);
  };

  const attendanceRecords = attendance ?? [];
  const users = usersQuery.data ?? [];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("staff.title")}</h1>
        </div>
        {can("staff.create") ? (
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus size={16} aria-hidden="true" /> {t("staff.addMember")}
          </button>
        ) : null}
      </div>

      <AttendancePanel userId={currentUserId} records={attendanceRecords} />

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("staff.performance.member")}</h2>
          <span className="text-xs text-muted tabular-nums">{users.length}</span>
        </div>
        <div className="panel-body space-y-3">
          {usersQuery.isLoading ? <LoadingState label={t("common.states.loading")} /> : null}
          {usersQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
          {!usersQuery.isLoading && !usersQuery.isError ? (
            <DataTable<StaffUserRecord>
              data={users}
              columns={
                [
                  {
                    id: "name",
                    header: t("common.labels.name"),
                    cell: (user) => (
                      <div className="min-w-0">
                        <div className="font-medium">{user.name}</div>
                        <div className="muted text-xs">
                          {user.username ? `@${user.username}` : user.email}
                        </div>
                        {user.monthlySalary === null || user.monthlySalary === undefined ? null : (
                          <div className="muted text-xs tabular-nums">
                            {t("common.labels.monthlySalary")}: {money(Number(user.monthlySalary))}
                          </div>
                        )}
                      </div>
                    ),
                    value: (user) => `${user.name} ${user.username ?? ""} ${user.email}`,
                    sortable: true,
                  },
                  {
                    id: "role",
                    header: t("common.labels.role"),
                    cell: (user) => user.role?.name ?? "",
                    value: (user) => user.role?.name ?? "",
                    sortable: true,
                  },
                  {
                    id: "branch",
                    header: t("common.labels.branch"),
                    cell: (user) => user.branch?.name || t("common.labels.allBranches"),
                    value: (user) => user.branch?.name ?? "",
                    sortable: true,
                  },
                  {
                    id: "status",
                    header: t("common.labels.status"),
                    cell: (user) => (
                      <span
                        className={
                          user.active ? "status-badge status-success" : "status-badge status-danger"
                        }
                      >
                        {user.active ? t("common.labels.active") : t("common.labels.inactive")}
                      </span>
                    ),
                    value: (user) =>
                      user.active ? t("common.labels.active") : t("common.labels.inactive"),
                  },
                  {
                    id: "attendance",
                    header: t("staff.fields.attendance"),
                    cell: (user) => {
                      const onShift = Boolean(findOpenAttendance(attendanceRecords, user.id));
                      return (
                        <span
                          className={onShift ? "status-badge status-success" : "status-badge"}
                        >
                          {onShift
                            ? t("staff.attendance.onShift")
                            : t("staff.attendance.offShift")}
                        </span>
                      );
                    },
                    value: (user) =>
                      findOpenAttendance(attendanceRecords, user.id) ? "on" : "off",
                  },
                  ...(can("staff.update") || can("staff.delete")
                    ? ([
                        {
                          id: "actions",
                          header: t("staff.fields.actions"),
                          cell: (user: StaffUserRecord) => (
                            <div className="flex flex-wrap justify-end gap-2">
                              {can("staff.update") ? (
                                <button
                                  type="button"
                                  className="btn-ghost px-2 py-1 text-xs"
                                  onClick={() => openEdit(user)}
                                  aria-label={`${t("common.actions.edit")} ${user.name}`}
                                >
                                  <Pencil size={14} aria-hidden /> {t("common.actions.edit")}
                                </button>
                              ) : null}
                              {can("staff.delete") && user.id !== currentUserId ? (
                                <button
                                  type="button"
                                  className="btn-danger px-2 py-1 text-xs"
                                  onClick={() => setPendingDelete(user)}
                                  aria-label={`${t("common.actions.delete")} ${user.name}`}
                                >
                                  <Trash2 size={14} aria-hidden /> {t("common.actions.delete")}
                                </button>
                              ) : null}
                            </div>
                          ),
                          align: "right" as const,
                        },
                      ] satisfies DataTableColumn<StaffUserRecord>[])
                    : []),
                ] satisfies DataTableColumn<StaffUserRecord>[]
              }
              getRowId={(user) => user.id}
              ariaLabel={t("staff.performance.member")}
              emptyLabel={t("common.states.empty")}
              filters={[
                {
                  id: "role",
                  label: t("common.labels.role"),
                  options: (roles ?? []).map((role) => ({ label: role.name, value: role.id })),
                  getValue: (user) => user.role?.id ?? user.roleId ?? "",
                },
                {
                  id: "status",
                  label: t("common.labels.status"),
                  options: [
                    { label: t("common.labels.active"), value: "active" },
                    { label: t("common.labels.inactive"), value: "inactive" },
                  ],
                  getValue: (user) => (user.active ? "active" : "inactive"),
                },
                {
                  id: "attendance",
                  label: t("staff.fields.attendance"),
                  options: [
                    { label: t("staff.attendance.onShift"), value: "on" },
                    { label: t("staff.attendance.offShift"), value: "off" },
                  ],
                  getValue: (user) => (findOpenAttendance(attendanceRecords, user.id) ? "on" : "off"),
                },
              ]}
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
          ) : null}
        </div>
      </section>

      <StaffPerformanceReport />

      <Dialog open={show} onOpenChange={setShow}>
        <DialogContent closeLabel={t("common.actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {editing ? `${t("common.actions.edit")} ${editing.name}` : t("staff.addMember")}
            </DialogTitle>
          </DialogHeader>
          <label className="block">
            <span className="field-label">{t("common.labels.name")}</span>
            <input
              className="control-input w-full min-w-0 w-full min-w-0"
              placeholder={t("common.labels.name")}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.username")}</span>
            <input
              className="control-input w-full min-w-0 w-full min-w-0"
              placeholder="admin"
              autoComplete="username"
              value={form.username}
              onChange={(event) => {
                setSaveError("");
                setForm({ ...form, username: event.target.value });
              }}
            />
            <span className="field-help">{t("staff.usernameHint")}</span>
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.email")}</span>
            <input
              className="control-input w-full min-w-0 w-full min-w-0"
              type="email"
              placeholder={t("common.labels.email")}
              value={form.email}
              onChange={(event) => {
                setSaveError("");
                setForm({ ...form, email: event.target.value });
              }}
            />
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.password")}</span>
            <input
              className="control-input w-full min-w-0 w-full min-w-0"
              type="password"
              placeholder={t("common.labels.password")}
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={(event) => {
                setPasswordError("");
                setForm({ ...form, password: event.target.value });
              }}
            />
            {passwordError ? (
              <span role="alert" className="field-help text-danger">{passwordError}</span>
            ) : null}
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.monthlySalary")}</span>
            <input
              id="staff-monthly-salary"
              className="control-input w-full min-w-0 tabular-nums"
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              placeholder="0"
              aria-invalid={Boolean(salaryError)}
              value={form.monthlySalary}
              onChange={(event) => {
                setSalaryError("");
                setForm({ ...form, monthlySalary: event.target.value });
              }}
            />
            <span className="field-help">{t("staff.salaryHint")}</span>
            {salaryError ? (
              <span role="alert" className="field-help text-danger">{salaryError}</span>
            ) : null}
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.role")}</span>
            <select
              className="control-input w-full min-w-0 w-full min-w-0"
              value={form.roleId}
              onChange={(event) => setForm({ ...form, roleId: event.target.value })}
            >
              <option value="">{t("staff.selectRole")}</option>
              {(roles ?? [])
                .filter((role) => isSuperAdmin || !/super\s*admin/i.test(role.name))
                .map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.branch")}</span>
            <select
              className="control-input w-full min-w-0 w-full min-w-0"
              value={form.branchId}
              onChange={(event) => setForm({ ...form, branchId: event.target.value })}
            >
              <option value="">{t("common.labels.allBranches")}</option>
              {(branches ?? []).map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
          {saveError ? (
            <div role="alert" className="field-help text-danger">{saveError}</div>
          ) : null}
          <DialogActions
            cancelLabel={t("common.actions.cancel")}
            confirmLabel={t("common.actions.save")}
            onCancel={() => setShow(false)}
            onConfirm={() => {
              const username = form.username.trim().toLowerCase();
              if (username && !/^[a-z0-9._-]{3,30}$/.test(username)) {
                setPasswordError(t("validation.username.invalid"));
                return;
              }
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
                setPasswordError(t("validation.email.invalid"));
                return;
              }
              if (!editing && form.password.length < 8) {
                setPasswordError(t("validation.password.min"));
                return;
              }
              if (editing && form.password && form.password.length < 8) {
                setPasswordError(t("validation.password.min"));
                return;
              }
              if (parseMonthlySalary(form.monthlySalary) === null) {
                setSalaryError(t("validation.salary.invalid"));
                return;
              }
              setPasswordError("");
              setSalaryError("");
              setSaveError("");
              save.mutate();
            }}
            disabled={save.isPending}
          />
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
        onConfirm={() => (pendingDelete ? remove.mutateAsync(pendingDelete) : undefined)}
        title={t("staff.confirm.delete", { name: pendingDelete?.name ?? "" })}
        recordName={pendingDelete?.name ?? "—"}
        recordId={pendingDelete?.id ?? "—"}
        module={t("nav.staff")}
        level="critical"
        confirmLabel={t("common.actions.delete")}
        cancelLabel={t("common.actions.cancel")}
        closeLabel={t("common.actions.close")}
        loading={remove.isPending}
      />
    </div>
  );
}
