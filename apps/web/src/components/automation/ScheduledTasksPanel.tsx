"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Select,
  Switch,
  useToast,
  type DataTableColumn,
} from "@restaurant-pos/ui";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import {
  AUTOMATION_KEYS,
  createScheduledTask,
  deleteScheduledTask,
  runScheduledTask,
  updateScheduledTask,
} from "./api";
import { AUTOMATION_LABELS } from "./constants";
import { filterTasks, formatTimestamp, fromDateTimeLocal, toDateTimeLocal } from "./helpers";
import { useRules, useScheduledTasks } from "./hooks";
import RecordTable from "./RecordTable";
import type { ScheduledTask } from "./types";

interface ScheduledTasksPanelProps {
  canView: boolean;
  canManage: boolean;
}

interface TaskForm {
  id: string | null;
  name: string;
  ruleId: string;
  cadence: string;
  nextRunAt: string;
  enabled: boolean;
}

const emptyForm = (): TaskForm => ({
  id: null,
  name: "",
  ruleId: "",
  cadence: "",
  nextRunAt: toDateTimeLocal(new Date().toISOString()),
  enabled: true,
});

function toForm(task: ScheduledTask): TaskForm {
  return {
    id: task.id,
    name: task.name,
    ruleId: task.ruleId,
    cadence: task.cadence,
    nextRunAt: toDateTimeLocal(task.nextRunAt),
    enabled: Boolean(task.enabled),
  };
}

export function ScheduledTasksPanel({ canView, canManage }: ScheduledTasksPanelProps) {
  const common = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const tasksQuery = useScheduledTasks(canView);
  const rulesQuery = useRules(canView);
  const [search, setSearch] = useState("");
  const [enabled, setEnabled] = useState("all");
  const [form, setForm] = useState<TaskForm | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ScheduledTask | null>(null);

  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const visible = useMemo(() => filterTasks(tasks, search, enabled), [tasks, search, enabled]);
  const ruleName = (id: string) => rules.find((rule) => rule.id === id)?.name ?? id;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.tasks });
    void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.runs });
  };

  const save = useMutation({
    mutationFn: () => {
      if (!form) throw new Error("Missing scheduled task form");
      const payload = {
        name: form.name.trim(),
        ruleId: form.ruleId,
        cadence: form.cadence.trim(),
        nextRunAt: fromDateTimeLocal(form.nextRunAt),
        enabled: form.enabled,
      };
      return form.id ? updateScheduledTask(form.id, payload) : createScheduledTask(payload);
    },
    onSuccess: () => {
      invalidate();
      setForm(null);
      toast({ title: AUTOMATION_LABELS.taskSaved, tone: "success" });
    },
  });

  const run = useMutation({
    mutationFn: runScheduledTask,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.runs });
      void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.tasks });
      toast({ title: AUTOMATION_LABELS.executed, tone: "success" });
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) =>
      updateScheduledTask(id, { enabled: value }),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteScheduledTask(id),
    onSuccess: () => {
      invalidate();
      setPendingDelete(null);
      toast({ title: AUTOMATION_LABELS.taskDeleted, tone: "success" });
    },
  });

  const columns: DataTableColumn<ScheduledTask>[] = [
    {
      id: "name",
      header: AUTOMATION_LABELS.ruleName,
      cell: (task) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{task.name}</div>
          <div className="truncate font-mono text-xs text-muted">{task.id}</div>
        </div>
      ),
      value: (task) => `${task.name} ${task.id}`,
      sortable: true,
    },
    {
      id: "rule",
      header: AUTOMATION_LABELS.rule,
      cell: (task) => ruleName(task.ruleId),
      value: (task) => ruleName(task.ruleId),
    },
    {
      id: "cadence",
      header: AUTOMATION_LABELS.cadence,
      cell: (task) => task.cadence,
      value: (task) => task.cadence,
    },
    {
      id: "nextRunAt",
      header: AUTOMATION_LABELS.nextRun,
      cell: (task) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(task.nextRunAt, locale)}
        </span>
      ),
      value: (task) => task.nextRunAt,
    },
    {
      id: "lastStatus",
      header: AUTOMATION_LABELS.lastStatus,
      cell: (task) =>
        task.lastStatus ? <Badge tone="info">{task.lastStatus}</Badge> : <span className="text-muted">—</span>,
      value: (task) => task.lastStatus ?? "",
    },
    {
      id: "enabled",
      header: AUTOMATION_LABELS.enabled,
      cell: (task) => (
        <Switch
          checked={Boolean(task.enabled)}
          disabled={!canManage || toggle.isPending}
          label={AUTOMATION_LABELS.enabled}
          onCheckedChange={(value) => toggle.mutate({ id: task.id, value })}
        />
      ),
      value: (task) => (task.enabled ? "enabled" : "disabled"),
    },
    {
      id: "actions",
      header: AUTOMATION_LABELS.actionsColumn,
      align: "right",
      cell: (task) =>
        canManage ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              isPending={run.isPending}
              onClick={() => run.mutate(task.id)}
              aria-label={`${AUTOMATION_LABELS.runNow} ${task.name}`}
            >
              {AUTOMATION_LABELS.runNow}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setForm(toForm(task))}>
              {common("actions.edit")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() => setPendingDelete(task)}
              aria-label={`${common("actions.delete")} ${task.name}`}
            >
              {common("actions.delete")}
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <section className="panel" id="automation-scheduled-tasks-table">
      <div className="panel-header">
        <h2 className="section-title">{AUTOMATION_LABELS.schedule}</h2>
        {canManage ? (
          <Button type="button" size="sm" onClick={() => setForm(emptyForm())}>
            {AUTOMATION_LABELS.newTask}
          </Button>
        ) : null}
      </div>
      <div className="panel-body">
        <RecordTable<ScheduledTask>
          rows={visible}
          columns={columns}
          getRowId={(task) => task.id}
          ariaLabel={AUTOMATION_LABELS.schedule}
          isLoading={tasksQuery.isLoading || rulesQuery.isLoading}
          isError={tasksQuery.isError || rulesQuery.isError}
          search={search}
          onSearchChange={setSearch}
          filters={[
            {
              id: "enabled",
              label: AUTOMATION_LABELS.enabled,
              value: enabled,
              onChange: setEnabled,
              options: [
                { label: AUTOMATION_LABELS.allStatuses, value: "all" },
                { label: AUTOMATION_LABELS.enabled, value: "enabled" },
                { label: AUTOMATION_LABELS.enabled, value: "disabled" },
              ],
            },
          ]}
        />
      </div>

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        onConfirm={() => (pendingDelete ? remove.mutateAsync(pendingDelete.id) : undefined)}
        title={AUTOMATION_LABELS.confirmTaskDelete}
        description={pendingDelete?.name ?? ""}
        recordName={pendingDelete?.name ?? "—"}
        recordId={pendingDelete?.id ?? "—"}
        module={AUTOMATION_LABELS.title}
        level="critical"
        confirmLabel={common("actions.delete")}
        cancelLabel={common("actions.cancel")}
        closeLabel={common("actions.close")}
        loading={remove.isPending}
      />

      <Dialog open={form !== null} onOpenChange={(open) => (!open ? setForm(null) : undefined)}>
        <DialogContent closeLabel={common("actions.close")} className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {form?.id ? AUTOMATION_LABELS.editTask : AUTOMATION_LABELS.newTask}
            </DialogTitle>
          </DialogHeader>
          {form ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={AUTOMATION_LABELS.ruleName} htmlFor="automation-task-name" className="sm:col-span-2">
                <Input
                  id="automation-task-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </Field>
              <Field label={AUTOMATION_LABELS.rule} htmlFor="automation-task-rule" className="sm:col-span-2">
                <Select
                  id="automation-task-rule"
                  value={form.ruleId}
                  placeholder={common("actions.select")}
                  options={rules.map((rule) => ({ id: rule.id, label: rule.name }))}
                  onChange={(value) => setForm({ ...form, ruleId: value })}
                />
              </Field>
              <Field label={AUTOMATION_LABELS.cadence} htmlFor="automation-task-cadence">
                <Input
                  id="automation-task-cadence"
                  value={form.cadence}
                  onChange={(event) => setForm({ ...form, cadence: event.target.value })}
                />
              </Field>
              <Field label={AUTOMATION_LABELS.nextRun} htmlFor="automation-task-next-run">
                <Input
                  id="automation-task-next-run"
                  type="datetime-local"
                  value={form.nextRunAt}
                  onChange={(event) => setForm({ ...form, nextRunAt: event.target.value })}
                />
              </Field>
              <Switch
                checked={form.enabled}
                label={AUTOMATION_LABELS.enabled}
                onCheckedChange={(enabled) => setForm({ ...form, enabled })}
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setForm(null)}>
              {common("actions.cancel")}
            </Button>
            <Button
              type="button"
              isPending={save.isPending}
              disabled={!form?.name.trim() || !form.ruleId || !form.cadence.trim()}
              onClick={() => save.mutate()}
            >
              {common("actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default ScheduledTasksPanel;
