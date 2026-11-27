"use client";

import { useState } from "react";
import type { EnterpriseNavItem } from "@restaurant-pos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableContent,
  TableHeader,
  TableRow,
  useToast,
} from "@restaurant-pos/ui";
import { ChevronLeft, ChevronRight, Eye, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { EnterpriseFilters } from "@/components/enterprise/EnterpriseFilters";
import { EnterprisePageShell } from "@/components/enterprise/EnterprisePageShell";
import { EnterpriseResourceForm } from "@/components/enterprise/EnterpriseResourceForm";
import { usePermissions } from "@/hooks/usePermissions";
import api from "@/lib/api";
import {
  EMPTY_ENTERPRISE_FILTERS,
  displayValue,
  enterpriseResourcePath,
  humanizeColumn,
  isSafeKey,
  normalizeListResponse,
  requestParams,
  sanitizeRecord,
  visibleColumns,
  workspaceWritePermission,
  type EnterpriseFilterValues,
  type EnterpriseRecord,
} from "@/lib/enterprise/contract";
import { translatedLabel, type EnterpriseTranslator } from "@/lib/enterprise/i18n";

interface EnterpriseResourceWorkspaceProps {
  descriptor: EnterpriseNavItem;
}

type EditorState = { mode: "create" | "edit"; record: EnterpriseRecord | null };

export function EnterpriseResourceWorkspace({ descriptor }: EnterpriseResourceWorkspaceProps) {
  const common = useTranslations("enterprise.common") as EnterpriseTranslator;
  const { can } = usePermissions();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const path = enterpriseResourcePath(descriptor.key);

  const [filters, setFilters] = useState<EnterpriseFilterValues>(EMPTY_ENTERPRISE_FILTERS);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [viewRecord, setViewRecord] = useState<EnterpriseRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterpriseRecord | null>(null);

  const canView = can(descriptor.permission);
  const canCreate = can(workspaceWritePermission(descriptor.permission, "create"));
  const canEdit = can(workspaceWritePermission(descriptor.permission, "write"));
  const canDelete = can(workspaceWritePermission(descriptor.permission, "write"));
  const canRestore = Boolean(descriptor.supportsRestore) && canEdit;

  const listQuery = useQuery({
    queryKey: ["enterprise", "resources", descriptor.key, filters],
    queryFn: async () => {
      const response = await api.get<unknown>(path, { params: requestParams(filters) });
      return normalizeListResponse(response.data);
    },
    enabled: canView,
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["enterprise", "resources", descriptor.key] });

  const saveMutation = useMutation({
    mutationFn: async ({
      mode,
      id,
      payload,
    }: {
      mode: "create" | "edit";
      id?: string;
      payload: Record<string, unknown>;
    }) => {
      if (mode === "create") return api.post(path, payload);
      return api.patch(`${path}/${encodeURIComponent(id ?? "")}`, payload);
    },
    onSuccess: async () => {
      await invalidate();
      toast({ title: translatedLabel(common, "success", "Saved successfully"), tone: "success" });
      setEditor(null);
    },
    onError: () => toast({ title: translatedLabel(common, "error", "Something went wrong"), tone: "error" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`${path}/${encodeURIComponent(id)}`),
    onSuccess: async () => {
      await invalidate();
      toast({ title: translatedLabel(common, "success", "Saved successfully"), tone: "success" });
    },
    onError: () => toast({ title: translatedLabel(common, "error", "Something went wrong"), tone: "error" }),
  });

  const restoreMutation = useMutation({
    mutationFn: async (id: string) => api.post(`${path}/${encodeURIComponent(id)}/restore`, {}),
    onSuccess: async () => {
      await invalidate();
      toast({ title: translatedLabel(common, "success", "Saved successfully"), tone: "success" });
    },
    onError: () => toast({ title: translatedLabel(common, "error", "Something went wrong"), tone: "error" }),
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const safePage = Math.max(1, Math.min(filters.page, Math.max(1, Math.ceil(total / filters.pageSize))));
  const columns = visibleColumns(descriptor);
  const canShowTable = canView && !listQuery.isLoading && !listQuery.isError && items.length > 0;

  const recordId = (record: EnterpriseRecord) => String(record.id ?? record.key ?? "");
  const initialValues = editor?.record as EnterpriseRecord | null | undefined;

  return (
    <EnterprisePageShell
      descriptor={descriptor}
      canView={canView}
      loading={listQuery.isLoading}
      error={listQuery.isError}
      empty={!listQuery.isLoading && !listQuery.isError && items.length === 0}
      actions={
        canCreate ? (
          <Button
            type="button"
            size="sm"
            data-testid="enterprise-resource-create"
            onClick={() => setEditor({ mode: "create", record: null })}
          >
            <Plus size={15} aria-hidden /> {common("add")}
          </Button>
        ) : null
      }
    >
      {canView ? (
        <section className="panel" data-testid="enterprise-resource-panel">
          <div className="panel-header">
            <h2 className="section-title">{descriptor.label}</h2>
            <span className="tabular-nums text-xs text-muted" data-testid="enterprise-resource-total">
              {total}
            </span>
          </div>
          <div className="panel-body space-y-4">
            <EnterpriseFilters descriptor={descriptor} value={filters} onChange={setFilters} />

            {canShowTable ? (
              <>
                <Table data-testid="enterprise-resource-table">
                  <TableContent>
                    <TableHeader>
                      <TableRow>
                        {columns.map((column) => (
                          <TableColumn key={column}>{humanizeColumn(column)}</TableColumn>
                        ))}
                        <TableColumn className="text-right">{common("view")}</TableColumn>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((record, index) => {
                        const id = recordId(record) || `row-${index}`;
                        return (
                          <TableRow key={id} data-testid={`enterprise-resource-row-${id}`}>
                            {columns.map((column) => (
                              <TableCell key={column} className="max-w-xs truncate">
                                {displayValue(record[column])}
                              </TableCell>
                            ))}
                            <TableCell>
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  data-testid={`enterprise-row-view-${id}`}
                                  onClick={() => setViewRecord(sanitizeRecord(record))}
                                >
                                  <Eye size={14} aria-hidden /> {common("view")}
                                </Button>
                                {canEdit ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    data-testid={`enterprise-row-edit-${id}`}
                                    onClick={() => setEditor({ mode: "edit", record })}
                                  >
                                    <Pencil size={14} aria-hidden /> {common("edit")}
                                  </Button>
                                ) : null}
                                {canDelete ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    data-testid={`enterprise-row-delete-${id}`}
                                    onClick={() => setPendingDelete(record)}
                                  >
                                    <Trash2 size={14} aria-hidden /> {common("delete")}
                                  </Button>
                                ) : null}
                                {canRestore ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    data-testid={`enterprise-row-restore-${id}`}
                                    disabled={restoreMutation.isPending}
                                    onClick={() => restoreMutation.mutate(id)}
                                  >
                                    <RotateCcw size={14} aria-hidden /> {common("restore")}
                                  </Button>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </TableContent>
                </Table>

                <div
                  className="flex flex-wrap items-center justify-between gap-2"
                  data-testid="enterprise-resource-pagination"
                >
                  <span className="text-xs tabular-nums text-muted" data-testid="enterprise-resource-page">
                    {safePage} / {Math.max(1, Math.ceil(total / filters.pageSize))}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid="enterprise-resource-prev-page"
                      disabled={safePage <= 1}
                      onClick={() => setFilters((current) => ({ ...current, page: safePage - 1 }))}
                    >
                      <ChevronLeft size={14} aria-hidden /> {translatedLabel(common, "back", "Back")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid="enterprise-resource-next-page"
                      disabled={safePage >= Math.max(1, Math.ceil(total / filters.pageSize))}
                      onClick={() => setFilters((current) => ({ ...current, page: safePage + 1 }))}
                    >
                      {translatedLabel(common, "next", "Next")} <ChevronRight size={14} aria-hidden />
                    </Button>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      <Dialog open={editor !== null} onOpenChange={(open) => { if (!open) setEditor(null); }}>
        <DialogContent
          closeLabel={translatedLabel(common, "close", "Close")}
          className="max-h-screen max-w-2xl overflow-y-auto"
          data-testid="enterprise-resource-dialog"
        >
          <DialogHeader>
            <DialogTitle data-testid="enterprise-resource-dialog-title">
              {editor?.mode === "edit" ? common("edit") : common("add")} · {descriptor.label}
            </DialogTitle>
            <DialogDescription>{descriptor.key}</DialogDescription>
          </DialogHeader>
          {editor ? (
            <EnterpriseResourceForm
              key={`${editor.mode}-${editor.record ? recordId(editor.record) : "new"}`}
              descriptor={descriptor}
              mode={editor.mode}
              initialValues={initialValues}
              submitting={saveMutation.isPending}
              onCancel={() => setEditor(null)}
              onSubmit={(payload) =>
                saveMutation.mutate({
                  mode: editor.mode,
                  id: editor.record ? recordId(editor.record) : undefined,
                  payload,
                })
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={viewRecord !== null} onOpenChange={(open) => { if (!open) setViewRecord(null); }}>
        <DialogContent
          closeLabel={translatedLabel(common, "close", "Close")}
          className="max-h-screen max-w-2xl overflow-y-auto"
          data-testid="enterprise-record-dialog"
        >
          <DialogHeader>
            <DialogTitle>{descriptor.label}</DialogTitle>
            <DialogDescription>{viewRecord ? recordId(viewRecord) : ""}</DialogDescription>
          </DialogHeader>
          {viewRecord ? (
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="enterprise-record-details">
              {Object.entries(sanitizeRecord(viewRecord))
                .filter(([key]) => isSafeKey(key))
                .map(([key, value]) => (
                  <div key={key} className="min-w-0 rounded-[var(--radius-md)] border border-line p-2">
                    <dt className="eyebrow truncate">{humanizeColumn(key)}</dt>
                    <dd className="break-words text-sm">{displayValue(value)}</dd>
                  </div>
                ))}
            </dl>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <DialogContent
          closeLabel={translatedLabel(common, "close", "Close")}
          showClose={false}
          className="max-w-md"
          data-testid="enterprise-delete-dialog"
        >
          <DialogHeader>
            <DialogTitle>{common("delete")}?</DialogTitle>
            <DialogDescription data-testid="enterprise-delete-description">
              {pendingDelete ? recordId(pendingDelete) : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              data-testid="enterprise-delete-cancel"
              onClick={() => setPendingDelete(null)}
            >
              {common("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              data-testid="enterprise-delete-confirm"
              disabled={deleteMutation.isPending}
              onClick={async () => {
                if (!pendingDelete) return;
                try {
                  await deleteMutation.mutateAsync(recordId(pendingDelete));
                  setPendingDelete(null);
                } catch {
                  // Keep the dialog open so the operator can retry or cancel.
                }
              }}
            >
              {common("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </EnterprisePageShell>
  );
}
