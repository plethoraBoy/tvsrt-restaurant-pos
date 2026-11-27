"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Badge,
  Button,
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
import { listHeldDrafts } from "@/lib/pos/heldDrafts";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { usePermissions } from "@/hooks/usePermissions";
import { draftTime, getDraftKey, getDraftPayload, normalizePosDrafts, summarizeDraftPayload } from "./draftHelpers";
import type { PosDraftRecord } from "./types";
import { dateText } from "./utils";
import AccessDenied from "./AccessDenied";

const DRAFTS_KEY = ["advanced", "pos-drafts"] as const;

export default function DraftsPanel() {
  const t = useTranslations("business");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canSync = can("drafts.sync");
  const [syncing, setSyncing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ key: string; label: string } | null>(null);

  const draftsQuery = useQuery({
    queryKey: DRAFTS_KEY,
    queryFn: async () => normalizePosDrafts((await api.get("/pos-drafts")).data),
    enabled: canSync,
  });

  const drafts = useMemo(() => draftsQuery.data ?? [], [draftsQuery.data]);

  const remove = useMutation({
    mutationFn: async (key: string) => api.delete(`/pos-drafts/${encodeURIComponent(key)}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: DRAFTS_KEY });
      toast({ title: tCommon("states.success"), tone: "success" });
      setPendingDelete(null);
    },
    onError: () => toast({ title: tCommon("states.error"), tone: "error" }),
  });

  /** Pushes locally held IndexedDB drafts that are not on the server yet. */
  const syncLocal = async () => {
    setSyncing(true);
    try {
      const local = await listHeldDrafts();
      const remoteKeys = new Set(drafts.map(getDraftKey));
      let synced = 0;
      for (const draft of local) {
        const key = draft.idempotencyKey;
        if (!key || remoteKeys.has(key)) continue;
        await api.put(`/pos-drafts/${encodeURIComponent(key)}`, {
          key,
          payload: draft.snapshot,
          status: draft.status,
          updatedAt: draft.updatedAt,
        });
        synced += 1;
      }
      await queryClient.invalidateQueries({ queryKey: DRAFTS_KEY });
      toast({
        title: tCommon("states.success"),
        description: `${synced}`,
        tone: "success",
      });
    } catch {
      toast({ title: tCommon("states.error"), tone: "error" });
    } finally {
      setSyncing(false);
    }
  };

  if (!canSync) return <AccessDenied />;

  return (
    <div className="space-y-4">
      <div className="toolbar">
        <Button type="button" variant="outline" isPending={syncing} onClick={() => void syncLocal()}>
          <RefreshCw size={14} aria-hidden /> {t("drafts.sync")}
        </Button>
      </div>

      {draftsQuery.isLoading ? <LoadingState label={tCommon("states.loading")} /> : null}
      {draftsQuery.isError ? <ErrorState label={tCommon("states.error")} /> : null}
      {!draftsQuery.isLoading && !draftsQuery.isError && drafts.length === 0 ? (
        <EmptyState label={tCommon("states.empty")} />
      ) : null}

      {drafts.length > 0 ? (
        <Table>
          <TableContent>
            <TableHeader>
              <TableRow>
                <TableColumn>{t("drafts.payload")}</TableColumn>
                <TableColumn>{t("common.key")}</TableColumn>
                <TableColumn>{t("common.status")}</TableColumn>
                <TableColumn>{t("common.updatedAt")}</TableColumn>
                <TableColumn aria-label={tCommon("actions.viewAll")} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {drafts.map((draft: PosDraftRecord, index) => {
                const key = getDraftKey(draft);
                const summary = summarizeDraftPayload(getDraftPayload(draft), locale);
                return (
                  <TableRow key={key || `${draft.id ?? "draft"}-${index}`}>
                    <TableCell>
                      <div className="max-w-sm truncate font-medium">
                        {summary.preview || t("drafts.payload")}
                      </div>
                      <div className="field-help tabular-nums">
                        {summary.itemCount} · {summary.quantity}
                        {summary.notes ? ` · ${summary.notes}` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-40 truncate font-mono text-xs">{key || "—"}</TableCell>
                    <TableCell>
                      <Badge tone="info">{draft.status || t("common.status")}</Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {dateText(draft.updatedAt ?? draft.createdAt) ||
                        (draftTime(draft) ? new Date(draftTime(draft)).toLocaleString() : "—")}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          aria-label={t("drafts.resume")}
                          disabled={!key}
                          onClick={() => router.push(`/pos?draft=${encodeURIComponent(key)}`)}
                        >
                          <Play size={14} aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="danger-soft"
                          aria-label={tCommon("actions.delete")}
                          disabled={!key || remove.isPending}
                          onClick={() =>
                            setPendingDelete({
                              key,
                              label: summary.preview || t("drafts.payload"),
                            })
                          }
                        >
                          <Trash2 size={14} aria-hidden />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableContent>
        </Table>
      ) : null}

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
        onConfirm={() => (pendingDelete ? remove.mutateAsync(pendingDelete.key) : undefined)}
        title={`${tCommon("actions.delete")} ${pendingDelete?.label ?? ""}?`}
        recordName={pendingDelete?.label ?? "—"}
        recordId={pendingDelete?.key ?? "—"}
        module={t("drafts.title")}
        level="warning"
        confirmLabel={tCommon("actions.delete")}
        cancelLabel={tCommon("actions.cancel")}
        closeLabel={tCommon("actions.close")}
        loading={remove.isPending}
      />
    </div>
  );
}
