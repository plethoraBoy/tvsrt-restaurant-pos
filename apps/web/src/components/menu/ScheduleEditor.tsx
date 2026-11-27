"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { ConfirmDeleteButton } from "@/components/common/ConfirmDeleteButton";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import {
  createSchedule,
  deleteSchedule,
  fetchBranches,
  fetchSchedules,
  updateSchedule,
  type SchedulePayload,
} from "@/lib/menu/api";
import { minuteToTime, timeToMinute } from "@/lib/menu/time";
import type { ApiSchedule } from "@/lib/menu/types";

const DAY_KEYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

const emptyDraft: SchedulePayload = {
  branchId: null,
  dayOfWeek: 1,
  startMinute: 9 * 60,
  endMinute: 17 * 60,
  enabled: true,
};

export function ScheduleEditor({ itemId }: { itemId: string }) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<Record<string, Partial<ApiSchedule>>>({});
  const [draft, setDraft] = useState<SchedulePayload>(emptyDraft);

  const { data, isLoading: schedulesLoading, isError: schedulesError } = useQuery({
    queryKey: queryKeys.menu.schedules(itemId),
    queryFn: () => fetchSchedules(itemId),
    ...queryOptionsFor("menu"),
  });
  const { data: branches, isLoading: branchesLoading, isError: branchesError } = useQuery({
    queryKey: ["branches"],
    queryFn: fetchBranches,
  });

  const rows = (data ?? []).map((row) => ({ ...row, ...(edits[row.id] ?? {}) }));

  const invalidate = () => {
    setEdits({});
    void queryClient.invalidateQueries({ queryKey: queryKeys.menu.schedules(itemId) });
  };
  const create = useMutation({ mutationFn: (payload: SchedulePayload) => createSchedule(itemId, payload), onSuccess: invalidate });
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<SchedulePayload> }) => updateSchedule(itemId, id, payload),
    onSuccess: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: string) => deleteSchedule(itemId, id), onSuccess: invalidate });

  const patchRow = (id: string, patch: Partial<ApiSchedule>) => {
    setEdits((current) => ({ ...current, [id]: { ...(current[id] ?? {}), ...patch } }));
  };

  const saveRow = (row: ApiSchedule) => {
    update.mutate({
      id: row.id,
      payload: {
        branchId: row.branchId ?? null,
        dayOfWeek: row.dayOfWeek,
        startMinute: row.startMinute,
        endMinute: row.endMinute,
        enabled: row.enabled,
      },
    });
  };

  if (schedulesError || branchesError) return <ErrorState label={t("common.states.error")} />;
  if (schedulesLoading || branchesLoading) return <LoadingState label={t("common.states.loading")} />;

  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="section-title">{t("menu.sections.schedules")}</h2>
      </div>
      <div className="panel-body space-y-4">
        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.id} className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-[var(--radius-md)] border border-line bg-surface p-3 md:grid-cols-6">
              <select
                className="control-input w-full min-w-0 text-sm"
                value={row.dayOfWeek}
                onChange={(event) => patchRow(row.id, { dayOfWeek: Number(event.target.value) })}
                aria-label={t("menu.fields.day")}
              >
                {DAY_KEYS.map((key, index) => (
                  <option key={key} value={index}>
                    {t(`menu.days.${key}`)}
                  </option>
                ))}
              </select>
              <input
                className="control-input w-full min-w-0 text-sm"
                type="time"
                value={minuteToTime(row.startMinute)}
                onChange={(event) => {
                  const minute = timeToMinute(event.target.value);
                  if (minute !== null) patchRow(row.id, { startMinute: minute });
                }}
                aria-label={t("common.labels.from")}
              />
              <input
                className="control-input w-full min-w-0 text-sm"
                type="time"
                value={minuteToTime(row.endMinute)}
                onChange={(event) => {
                  const minute = timeToMinute(event.target.value);
                  if (minute !== null) patchRow(row.id, { endMinute: minute });
                }}
                aria-label={t("common.labels.to")}
              />
              <select
                className="control-input w-full min-w-0 text-sm"
                value={row.branchId ?? ""}
                onChange={(event) => patchRow(row.id, { branchId: event.target.value || null })}
                aria-label={t("common.labels.branch")}
              >
                <option value="">{t("common.labels.allBranches")}</option>
                {(branches ?? []).map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={row.enabled}
                  onChange={(event) => patchRow(row.id, { enabled: event.target.checked })}
                />
                {t("menu.fields.enabled")}
              </label>
              <div className="toolbar justify-end">
                <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={() => saveRow(row)}>
                  {t("common.actions.save")}
                </button>
                <ConfirmDeleteButton
                  onConfirm={() => remove.mutateAsync(row.id)}
                  recordName={`${t(`menu.days.${DAY_KEYS[row.dayOfWeek] ?? "SUN"}`)} · ${minuteToTime(row.startMinute)}`}
                  recordId={row.id}
                  module={t("menu.sections.schedules")}
                  aria-label={t("common.actions.delete")}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-line bg-card text-danger transition-colors hover:border-danger"
                  loading={remove.isPending}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </ConfirmDeleteButton>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 border-t border-line pt-4 md:grid-cols-6">
          <label className="block">
            <span className="field-label">{t("menu.fields.day")}</span>
            <select
              className="control-input w-full min-w-0 text-sm"
              value={draft.dayOfWeek}
              onChange={(event) => setDraft({ ...draft, dayOfWeek: Number(event.target.value) })}
              aria-label={t("menu.fields.day")}
            >
              {DAY_KEYS.map((key, index) => (
                <option key={key} value={index}>
                  {t(`menu.days.${key}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.from")}</span>
            <input
              className="control-input w-full min-w-0 text-sm"
              type="time"
              value={minuteToTime(draft.startMinute)}
              onChange={(event) => {
                const minute = timeToMinute(event.target.value);
                if (minute !== null) setDraft({ ...draft, startMinute: minute });
              }}
              aria-label={t("common.labels.from")}
            />
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.to")}</span>
            <input
              className="control-input w-full min-w-0 text-sm"
              type="time"
              value={minuteToTime(draft.endMinute)}
              onChange={(event) => {
                const minute = timeToMinute(event.target.value);
                if (minute !== null) setDraft({ ...draft, endMinute: minute });
              }}
              aria-label={t("common.labels.to")}
            />
          </label>
          <label className="block">
            <span className="field-label">{t("common.labels.branch")}</span>
            <select
              className="control-input w-full min-w-0 text-sm"
              value={draft.branchId ?? ""}
              onChange={(event) => setDraft({ ...draft, branchId: event.target.value || null })}
              aria-label={t("common.labels.branch")}
            >
              <option value="">{t("common.labels.allBranches")}</option>
              {(branches ?? []).map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">{t("menu.fields.enabled")}</span>
            <span className="flex h-10 items-center">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
              />
            </span>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              className="btn-primary h-10 w-full gap-1 text-xs"
              disabled={draft.endMinute <= draft.startMinute}
              onClick={() => create.mutate(draft)}
            >
              <Plus size={14} aria-hidden="true" /> {t("common.actions.add")}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
