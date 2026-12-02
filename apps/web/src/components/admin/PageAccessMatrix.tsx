"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  Check,
  Copy,
  History,
  Minus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  useToast,
} from "@restaurant-pos/ui";
import {
  PAGE_ACCESS_ACTIONS,
  PAGE_ACCESS_PAGES,
  PAGE_ACCESS_SUBJECT_TYPES,
  permissionKeyForPage,
  type PageAccessAction,
  type PageAccessEffect,
  type PageAccessSubjectType,
} from "@restaurant-pos/shared";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { DialogActions } from "@/components/common/DialogActions";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import api from "@/lib/api";
import { queryKeys } from "@/lib/query/keys";
import { usePermissions } from "@/hooks/usePermissions";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";

type Grant = {
  id: string;
  pageKey: string;
  permissionKey: string;
  subjectType: PageAccessSubjectType;
  subjectId: string;
  effect: PageAccessEffect;
};

type Subject = { id: string; name: string; detail: string; role?: string | null };

type MatrixData = {
  pages: string[];
  actions: readonly PageAccessAction[];
  subjects: { users: Subject[]; roles: Subject[]; branches: Subject[] };
  permissions: { key: string; label: string }[];
  grants: Grant[];
};

type CellState = "ALLOW" | "DENY" | "INHERITED";

interface Entry {
  pageKey: string;
  permissionKey: string;
  subjectType: PageAccessSubjectType;
  subjectId: string;
  effect: PageAccessEffect;
}

const cellKey = (subjectType: string, subjectId: string, pageKey: string, action: string) =>
  `${subjectType}|${subjectId}|${pageKey}|${action}`;

function subjectName(subject: Subject) {
  return subject.detail ? `${subject.name} · ${subject.detail}` : subject.name;
}

/** Tri-state cell: inherited → allow → deny → inherited. Deny is always explicit. */
function StateButton({
  state,
  label,
  onClick,
  disabled = false,
}: {
  state: CellState;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const Icon = state === "ALLOW" ? Check : state === "DENY" ? X : Minus;
  return (
    <button
      type="button"
      data-state={state}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      title={label}
      className={`grid size-7 place-items-center rounded-[var(--radius-sm)] border text-xs outline-none transition-colors hover:brightness-95 active:brightness-90 focus-visible:ring-2 focus-visible:ring-[var(--focus,var(--primary))] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:brightness-100 disabled:focus-visible:ring-0 ${
        state === "ALLOW"
          ? "border-success bg-success/10 text-success"
          : state === "DENY"
            ? "border-danger bg-danger/10 text-danger"
            : "border-line bg-surface text-muted hover:text-foreground"
      }`}
    >
      <Icon size={13} aria-hidden />
    </button>
  );
}

export default function PageAccessMatrix() {
  const t = useTranslations("admin.pageAccess");
  const tCommon = useTranslations("common");
  const { can } = usePermissions();
  // Read once: every tri-state cell below is disabled (and removed from the
  // tab order) for viewers without roles.update; the data stays visible.
  const canUpdate = can("roles.update");
  const { toast } = useToast();
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [subjectType, setSubjectType] = useState<PageAccessSubjectType | "ALL">("ALL");
  const [selectedSubject, setSelectedSubject] = useState<PageAccessSubjectType>("USER");
  const [targetSubjectId, setTargetSubjectId] = useState("");
  const [pendingRemove, setPendingRemove] = useState<Grant | null>(null);
  const [pendingReset, setPendingReset] = useState<Subject | null>(null);
  const [dialog, setDialog] = useState<"grant" | "copy" | "groups" | "history" | null>(null);
  const [draft, setDraft] = useState<Map<string, CellState>>(new Map());
  const [grantForm, setGrantForm] = useState({ pageKey: "orders", permissionKey: "orders.view", effect: "ALLOW" as PageAccessEffect });
  const [copyForm, setCopyForm] = useState({ from: "", to: "", pageKey: "" });
  const [groupForm, setGroupForm] = useState({ roleId: "", pageKey: "orders", permissionKey: "orders.view", effect: "ALLOW" as PageAccessEffect });

  const matrixQuery = useQuery({
    queryKey: queryKeys.pageAccess.matrix(),
    queryFn: async () => (await api.get<MatrixData>("/page-access")).data,
  });
  const historyQuery = useQuery({
    queryKey: ["page-access", "history"],
    queryFn: async () => (await api.get<Array<{ id: string; action: string; details: string | null; before: string | null; after: string | null; createdAt: string; user?: { name: string } | null }>>("/audit?entity=PageAccessGrant&take=100")).data,
    enabled: dialog === "history",
  });

  const matrix = matrixQuery.data;
  const pages = useMemo(() => (matrix?.pages?.length ? matrix.pages : [...PAGE_ACCESS_PAGES]), [matrix?.pages]);
  const permissions = useMemo(() => matrix?.permissions ?? [], [matrix?.permissions]);
  const availableKeys = useMemo(() => permissions.map((permission) => permission.key), [permissions]);

  const subjects = useMemo(() => {
    if (!matrix) return [] as Array<{ type: PageAccessSubjectType; subject: Subject }>;
    const all: Array<{ type: PageAccessSubjectType; subject: Subject }> = [
      ...matrix.subjects.users.map((subject) => ({ type: "USER" as const, subject })),
      ...matrix.subjects.roles.map((subject) => ({ type: "ROLE" as const, subject })),
      ...matrix.subjects.branches.map((subject) => ({ type: "BRANCH" as const, subject })),
    ];
    const term = search.trim().toLowerCase();
    return all.filter(({ type, subject }) => {
      if (subjectType !== "ALL" && type !== subjectType) return false;
      if (!term) return true;
      return `${subject.name} ${subject.detail} ${subject.role ?? ""} ${type}`.toLowerCase().includes(term);
    });
  }, [matrix, search, subjectType]);

  const rows = useMemo(() => {
    if (!matrix) return [] as Array<{ type: PageAccessSubjectType; subject: Subject; page: string }>;
    const term = search.trim().toLowerCase();
    const result: Array<{ type: PageAccessSubjectType; subject: Subject; page: string }> = [];
    for (const item of subjects) {
      for (const page of pages) {
        if (term && !page.toLowerCase().includes(term) && !subjectName(item.subject).toLowerCase().includes(term)) continue;
        result.push({ ...item, page });
      }
    }
    return result.slice(0, 250);
  }, [matrix, pages, subjects, search]);

  const targetSubject =
    subjects.find((item) => item.type === selectedSubject && item.subject.id === targetSubjectId) ??
    subjects.find((item) => item.type === selectedSubject);

  const initialState = useMemo(() => {
    const map = new Map<string, CellState>();
    for (const grant of matrix?.grants ?? []) {
      const action = actionForKey(grant.permissionKey, pages);
      if (!action) continue;
      map.set(cellKey(grant.subjectType, grant.subjectId, grant.pageKey, action), grant.effect);
    }
    return map;
  }, [matrix, pages]);

  // Draft is reset explicitly on save/cancel/reset; the initial state is derived
  // from the server grants on every render, so a refetch never needs an effect.

  const currentState = (type: PageAccessSubjectType, id: string, page: string, action: PageAccessAction): CellState =>
    draft.get(cellKey(type, id, page, action)) ?? initialState.get(cellKey(type, id, page, action)) ?? "INHERITED";

  const dirty = useMemo(() => {
    const entries = [] as Array<{ key: string; state: CellState; entry?: Entry; grantId?: string }>;
    for (const [key, state] of draft) {
      if (state === (initialState.get(key) ?? "INHERITED")) continue;
      const [type, id, page, action] = key.split("|");
      const permissionKey = permissionKeyForPage(page, action as PageAccessAction, availableKeys);
      const original = (matrix?.grants ?? []).find(
        (grant) => grant.pageKey === page && grant.subjectId === id && grant.subjectType === type && permissionKeyForPage(page, action as PageAccessAction, availableKeys) === grant.permissionKey,
      );
      entries.push({
        key,
        state,
        grantId: original?.id,
        entry:
          state === "INHERITED" || !permissionKey
            ? undefined
            : { pageKey: page, permissionKey, subjectType: type as PageAccessSubjectType, subjectId: id, effect: state as PageAccessEffect },
      });
    }
    return entries;
  }, [draft, initialState, availableKeys, matrix]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.pageAccess.all() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.me() }),
    ]);
  };

  const upsert = useMutation({
    mutationFn: async (entries: Entry[]) => {
      if (!entries.length) return;
      await api.put("/page-access", { entries });
    },
    onSuccess: async () => {
      await invalidate();
      toast({ title: t("states.saved"), tone: "success" });
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const removeGrant = useMutation({
    mutationFn: async (grant: Grant) => api.delete(`/page-access/${grant.id}`),
    onSuccess: async () => {
      await invalidate();
      setPendingRemove(null);
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const reset = useMutation({
    mutationFn: async (subject: Subject) =>
      api.post("/page-access/reset", { subjectType: selectedSubject, subjectId: subject.id }),
    onSuccess: async () => {
      await invalidate();
      setPendingReset(null);
      setDraft(new Map());
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const copy = useMutation({
    mutationFn: async () =>
      api.post("/page-access/copy", {
        from: { subjectType: selectedSubject, subjectId: copyForm.from },
        to: { subjectType: selectedSubject, subjectId: copyForm.to },
        ...(copyForm.pageKey ? { pageKey: copyForm.pageKey } : {}),
      }),
    onSuccess: async () => {
      await invalidate();
      setDialog(null);
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const assignGroup = useMutation({
    mutationFn: async () =>
      api.put("/page-access", {
        entries: [{
          pageKey: groupForm.pageKey,
          permissionKey: groupForm.permissionKey,
          subjectType: "ROLE",
          subjectId: groupForm.roleId,
          effect: groupForm.effect,
        }],
      }),
    onSuccess: async () => {
      await invalidate();
      setDialog(null);
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: (error) => toast({ title: apiError(error), tone: "error" }),
  });

  const saveAll = async () => {
    const additions = dirty.filter((change) => change.entry).map((change) => change.entry!);
    const removals = dirty.filter((change) => change.state === "INHERITED" && change.grantId).map((change) => change.grantId!);
    await Promise.all([
      ...removals.map((id) => api.delete(`/page-access/${id}`)),
      upsert.mutateAsync(additions),
    ]);
    setDraft(new Map());
    await invalidate();
    toast({ title: t("states.saved"), tone: "success" });
  };

  const cycle = (type: PageAccessSubjectType, id: string, page: string, action: PageAccessAction) => {
    const key = cellKey(type, id, page, action);
    const next: Record<CellState, CellState> = { INHERITED: "ALLOW", ALLOW: "DENY", DENY: "INHERITED" };
    setDraft((current) => {
      const updated = new Map(current);
      updated.set(key, next[currentState(type, id, page, action)]);
      return updated;
    });
  };

  if (matrixQuery.isLoading) return <LoadingState label={t("states.loading")} />;
  if (matrixQuery.isError) return <ErrorState label={t("states.error")} />;
  if (!matrix) return <EmptyState label={t("states.empty")} />;

  const pageOptions = () => (
    <>
      {pages.map((page) => <option key={page} value={page}>{page}</option>)}
    </>
  );

  return (
    <div className="panel overflow-hidden">
      <div className="panel-header flex-wrap items-center gap-3">
        <div className="min-w-0">
          <h2 className="section-title flex items-center gap-2">
            <ShieldCheck size={16} aria-hidden /> {t("title")}
          </h2>
          <p className="mt-1 text-xs text-muted">{t("subtitle")}</p>
        </div>
        <div className="toolbar">
          {dirty.length ? <span className="status-badge status-warning">{t("states.dirty")} · {dirty.length}</span> : null}
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={!dirty.length || upsert.isPending} onClick={() => void saveAll()}>
            {t("actions.save")}
          </button>
          <button type="button" className="btn-ghost px-3 py-1.5 text-xs" disabled={!dirty.length} onClick={() => setDraft(new Map())}>
            {t("actions.cancel")}
          </button>
        </div>
      </div>

      <div className="panel-body space-y-4">
        <p className="text-caption text-muted">{t("help")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="control-input min-w-56 flex-1"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
          />
          <select
            className="control-input w-auto"
            value={subjectType}
            onChange={(event) => setSubjectType(event.target.value as PageAccessSubjectType | "ALL")}
            aria-label={`${t("subject")} — ${t("subjectTypes.all")}`}
          >
            <option value="ALL">{t("subjectTypes.all")}</option>
            {PAGE_ACCESS_SUBJECT_TYPES.map((type) => (
              <option key={type} value={type}>{t(`subjectTypes.${type}`)}</option>
            ))}
          </select>
          <select
            className="control-input w-auto"
            value={selectedSubject}
            onChange={(event) => setSelectedSubject(event.target.value as PageAccessSubjectType)}
            aria-label={`${t("subject")} — ${t("fields.group")}`}
          >
            {PAGE_ACCESS_SUBJECT_TYPES.map((type) => (
              <option key={type} value={type}>{t(`subjectTypes.${type}`)}</option>
            ))}
          </select>
          <select
            className="control-input w-auto"
            value={targetSubject?.subject.id ?? ""}
            onChange={(event) => setTargetSubjectId(event.target.value)}
            aria-label={`${t("subject")} — ${t("fields.user")}`}
          >
            {subjects.filter((item) => item.type === selectedSubject).map((item) => (
              <option key={item.subject.id} value={item.subject.id}>{subjectName(item.subject)}</option>
            ))}
          </select>
          {canUpdate ? (
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setDialog("grant")}>
              {t("actions.grant")}
            </button>
          ) : null}
          {canUpdate ? (
            <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setDialog("copy")}>
              <Copy size={14} aria-hidden /> {t("actions.copy")}
            </button>
          ) : null}
          {canUpdate ? (
            <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setDialog("groups")}>
              {t("actions.assignGroups")}
            </button>
          ) : null}
          {can("roles.delete") ? (
            <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setDialog("history")}>
              <History size={14} aria-hidden /> {t("actions.history")}
            </button>
          ) : null}
        </div>

        {rows.length === 0 ? <EmptyState label={t("states.empty")} /> : (
          <div className="max-w-full overflow-x-auto overscroll-x-contain">
            <table className="w-max min-w-full border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-surface">
                <tr>
                  <th scope="col" className="sticky left-0 z-30 min-w-56 border-b border-line bg-surface px-3 py-2 text-left font-semibold">
                    {t("page")} · {t("subject")}
                  </th>
                  {PAGE_ACCESS_ACTIONS.map((action) => (
                    <th key={action} scope="col" className="border-b border-line px-2 py-2 text-center font-semibold">
                      {t(`actionLabels.${action}`)}
                    </th>
                  ))}
                  {can("roles.delete") ? (
                    <th scope="col" className="border-b border-line px-2 py-2 text-center font-semibold">{tCommon("fields.actions")}</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ type, subject, page }) => {
                  const grant = (matrix.grants ?? []).find(
                    (item) => item.subjectType === type && item.subjectId === subject.id && item.pageKey === page,
                  );
                  const permissionKeys = new Set(
                    (matrix.grants ?? [])
                      .filter((item) => item.subjectType === type && item.subjectId === subject.id && item.pageKey === page)
                      .map((item) => item.permissionKey),
                  );
                  return (
                    <tr key={cellKey(type, subject.id, page, "row")}>
                      <th scope="row" className="sticky left-0 z-10 min-w-56 border-b border-line bg-surface px-3 py-2 text-left font-medium">
                        <span className="block truncate" title={page}>{page}</span>
                        <span className="block truncate text-caption text-muted" title={subjectName(subject)}>{subjectName(subject)}</span>
                      </th>
                      {PAGE_ACCESS_ACTIONS.map((action) => {
                        const permissionKey = permissionKeyForPage(page, action, availableKeys);
                        if (!permissionKey) {
                          return (
                            <td key={action} className="border-b border-line px-2 py-2 text-center text-muted" title={t("status.na")}>
                              <Minus size={13} className="mx-auto" role="img" aria-label={t("status.na")} />
                            </td>
                          );
                        }
                        const state = currentState(type, subject.id, page, action);
                        const statusLabel = t(`status.${state === "ALLOW" ? "allowed" : state === "DENY" ? "denied" : "inherited"}`);
                        const explicit = permissionKeys.has(permissionKey);
                        return (
                          <td key={action} className="border-b border-line px-2 py-2 text-center">
                            <StateButton
                              state={state}
                              disabled={!canUpdate}
                              label={`${page} · ${subject.name} · ${t(`actionLabels.${action}`)}: ${statusLabel}${explicit ? "" : ` (${t("status.inherited")})`}`}
                              onClick={() => canUpdate && cycle(type, subject.id, page, action)}
                            />
                          </td>
                        );
                      })}
                      {can("roles.delete") ? (
                        <td className="border-b border-line px-2 py-2 text-center">
                          {grant ? (
                            <button
                              type="button"
                              className="btn-ghost px-2 py-1 text-xs"
                              onClick={() => setPendingRemove(grant)}
                              aria-label={`${t("actions.remove")} ${page}`}
                            >
                              <Trash2 size={13} aria-hidden />
                            </button>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={dialog === "grant"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent closeLabel={t("actions.close")}>
          <DialogHeader><DialogTitle>{t("actions.grant")}</DialogTitle></DialogHeader>
          <label className="block"><span className="field-label">{t("fields.page")}</span>
            <select className="control-input w-full" value={grantForm.pageKey} onChange={(event) => {
              const pageKey = event.target.value;
              const permissionKey = permissionKeyForPage(pageKey, "view", availableKeys) ?? `${pageKey}.view`;
              setGrantForm({ ...grantForm, pageKey, permissionKey });
            }}>{pageOptions()}</select>
          </label>
          <label className="block"><span className="field-label">{t("fields.permission")}</span>
            <select className="control-input w-full" value={grantForm.permissionKey} onChange={(event) => setGrantForm({ ...grantForm, permissionKey: event.target.value })}>
              {availableKeys.filter((key) => key.startsWith(grantForm.pageKey) || key === "approvals.manage" || key.startsWith("access.")).map((key) => (
                <option key={key} value={key}>{key}</option>
              ))}
            </select>
          </label>
          <label className="block"><span className="field-label">{t("fields.effect")}</span>
            <select className="control-input w-full" value={grantForm.effect} onChange={(event) => setGrantForm({ ...grantForm, effect: event.target.value as PageAccessEffect })}>
              <option value="ALLOW">{t("effects.ALLOW")}</option>
              <option value="DENY">{t("effects.DENY")}</option>
            </select>
          </label>
          <DialogActions
            cancelLabel={t("actions.cancel")}
            confirmLabel={t("actions.apply")}
            onCancel={() => setDialog(null)}
            onConfirm={() => upsert.mutate([{
              pageKey: grantForm.pageKey,
              permissionKey: grantForm.permissionKey,
              subjectType: selectedSubject,
              subjectId: targetSubject?.subject.id ?? "",
              effect: grantForm.effect,
            }])}
            disabled={upsert.isPending || !targetSubject}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "copy"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent closeLabel={t("actions.close")}>
          <DialogHeader><DialogTitle>{t("actions.copy")}</DialogTitle></DialogHeader>
          <label className="block"><span className="field-label">{t("fields.user")}</span>
            <select className="control-input w-full" value={copyForm.from} onChange={(event) => setCopyForm({ ...copyForm, from: event.target.value })}>
              <option value="">—</option>
              {(matrix.subjects[selectedSubject === "USER" ? "users" : selectedSubject === "ROLE" ? "roles" : "branches"]).map((subject) => (
                <option key={subject.id} value={subject.id}>{subjectName(subject)}</option>
              ))}
            </select>
          </label>
          <label className="block"><span className="field-label">{t("actions.copy")} →</span>
            <select className="control-input w-full" value={copyForm.to} onChange={(event) => setCopyForm({ ...copyForm, to: event.target.value })}>
              <option value="">—</option>
              {(matrix.subjects[selectedSubject === "USER" ? "users" : selectedSubject === "ROLE" ? "roles" : "branches"]).map((subject) => (
                <option key={subject.id} value={subject.id}>{subjectName(subject)}</option>
              ))}
            </select>
          </label>
          <label className="block"><span className="field-label">{t("fields.page")}</span>
            <select className="control-input w-full" value={copyForm.pageKey} onChange={(event) => setCopyForm({ ...copyForm, pageKey: event.target.value })}>
              <option value="">{t("subjectTypes.all")}</option>
              {pages.map((page) => <option key={page} value={page}>{page}</option>)}
            </select>
          </label>
          <DialogActions
            cancelLabel={t("actions.cancel")}
            confirmLabel={t("actions.apply")}
            onCancel={() => setDialog(null)}
            onConfirm={() => copy.mutate()}
            disabled={copy.isPending || !copyForm.from || !copyForm.to || copyForm.from === copyForm.to}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "groups"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent closeLabel={t("actions.close")}>
          <DialogHeader><DialogTitle>{t("actions.assignGroups")}</DialogTitle></DialogHeader>
          <label className="block"><span className="field-label">{t("fields.group")}</span>
            <select className="control-input w-full" value={groupForm.roleId} onChange={(event) => setGroupForm({ ...groupForm, roleId: event.target.value })}>
              <option value="">—</option>
              {matrix.subjects.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </label>
          <label className="block"><span className="field-label">{t("fields.page")}</span>
            <select className="control-input w-full" value={groupForm.pageKey} onChange={(event) => {
              const pageKey = event.target.value;
              setGroupForm({ ...groupForm, pageKey, permissionKey: permissionKeyForPage(pageKey, "view", availableKeys) ?? `${pageKey}.view` });
            }}>{pageOptions()}</select>
          </label>
          <label className="block"><span className="field-label">{t("fields.permission")}</span>
            <select className="control-input w-full" value={groupForm.permissionKey} onChange={(event) => setGroupForm({ ...groupForm, permissionKey: event.target.value })}>
              {availableKeys.filter((key) => key.startsWith(groupForm.pageKey) || key.startsWith("access.")).map((key) => (
                <option key={key} value={key}>{key}</option>
              ))}
            </select>
          </label>
          <label className="block"><span className="field-label">{t("fields.effect")}</span>
            <select className="control-input w-full" value={groupForm.effect} onChange={(event) => setGroupForm({ ...groupForm, effect: event.target.value as PageAccessEffect })}>
              <option value="ALLOW">{t("effects.ALLOW")}</option>
              <option value="DENY">{t("effects.DENY")}</option>
            </select>
          </label>
          <DialogActions
            cancelLabel={t("actions.cancel")}
            confirmLabel={t("actions.apply")}
            onCancel={() => setDialog(null)}
            onConfirm={() => assignGroup.mutate()}
            disabled={assignGroup.isPending || !groupForm.roleId}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "history"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent closeLabel={t("actions.close")} className="max-h-[var(--layout-modal-max-height-lg)] overflow-y-auto">
          <DialogHeader><DialogTitle>{t("history.title")}</DialogTitle></DialogHeader>
          {historyQuery.isLoading ? <LoadingState label={t("states.loading")} /> : null}
          {historyQuery.isError ? <ErrorState label={t("states.error")} /> : null}
          {historyQuery.data?.length ? (
            <ul className="space-y-2">
              {historyQuery.data.map((entry) => (
                <li key={entry.id} className="rounded-[var(--radius-md)] border border-line px-3 py-2 text-xs">
                  <span className="font-semibold">{entry.action}</span> · {entry.details}
                  <span className="mt-1 block text-caption text-muted">
                    {entry.user?.name ?? "—"} · {new Date(entry.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          ) : historyQuery.data ? <EmptyState label={t("history.empty")} /> : null}
          <DialogActions cancelLabel={t("actions.cancel")} confirmLabel={t("actions.close")} onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)} />
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={pendingRemove !== null}
        onOpenChange={(open) => { if (!open) setPendingRemove(null); }}
        onConfirm={() => (pendingRemove ? removeGrant.mutateAsync(pendingRemove) : undefined)}
        title={t("confirm.remove", { name: pendingRemove?.subjectId ?? "", page: pendingRemove?.pageKey ?? "" })}
        description={t("confirm.remove", { name: pendingRemove?.subjectId ?? "", page: pendingRemove?.pageKey ?? "" })}
        recordName={pendingRemove?.permissionKey ?? "—"}
        recordId={pendingRemove?.id ?? "—"}
        module={t("title")}
        level="warning"
        confirmLabel={t("actions.remove")}
        cancelLabel={t("actions.cancel")}
        closeLabel={t("actions.close")}
        loading={removeGrant.isPending}
      />
      <ConfirmationDialog
        open={pendingReset !== null}
        onOpenChange={(open) => { if (!open) setPendingReset(null); }}
        onConfirm={() => (pendingReset ? reset.mutateAsync(pendingReset) : undefined)}
        title={t("confirm.reset", { name: pendingReset?.name ?? "" })}
        description={t("confirm.resetDetail")}
        recordName={pendingReset?.name ?? "—"}
        recordId={pendingReset?.id ?? "—"}
        module={t("title")}
        level="critical"
        confirmLabel={t("actions.reset")}
        cancelLabel={t("actions.cancel")}
        closeLabel={t("actions.close")}
        loading={reset.isPending}
      />
      {can("roles.delete") ? (
        <div className="flex justify-end px-3 pb-3">
          <button
            type="button"
            className="btn-danger px-3 py-1.5 text-xs"
            disabled={!targetSubject || reset.isPending}
            onClick={() => setPendingReset(targetSubject?.subject ?? null)}
          >
            <RotateCcw size={14} aria-hidden /> {t("actions.reset")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Reverse lookup used when a grant's cell state is first rendered. */
function actionForKey(permissionKey: string, pages: readonly string[]): PageAccessAction | undefined {
  for (const page of pages) {
    for (const action of PAGE_ACCESS_ACTIONS) {
      if (permissionKeyForPage(page, action) === permissionKey) return action;
    }
  }
  return undefined;
}
