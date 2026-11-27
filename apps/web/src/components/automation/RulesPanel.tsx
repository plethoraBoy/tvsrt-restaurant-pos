"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Switch, useToast, type DataTableColumn } from "@restaurant-pos/ui";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { AUTOMATION_KEYS, deleteRule, runRule, updateRule } from "./api";
import { AUTOMATION_LABELS, TRIGGER_LABELS, interpolate } from "./constants";
import { filterRules, formatTimestamp } from "./helpers";
import { useRules } from "./hooks";
import RecordTable from "./RecordTable";
import { WORKFLOW_TRIGGERS, type WorkflowRule } from "./types";

interface RulesPanelProps {
  canView: boolean;
  canManage: boolean;
  onEdit: (rule: WorkflowRule) => void;
  onNew: () => void;
}

export function RulesPanel({ canView, canManage, onEdit, onNew }: RulesPanelProps) {
  const common = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const rulesQuery = useRules(canView);
  const [search, setSearch] = useState("");
  const [trigger, setTrigger] = useState("all");
  const [pendingDelete, setPendingDelete] = useState<WorkflowRule | null>(null);

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const visible = useMemo(() => filterRules(rules, search, trigger), [rules, search, trigger]);

  const invalidateRules = () => {
    void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.rules });
    void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.runs });
  };

  const run = useMutation({
    mutationFn: runRule,
    onSuccess: (runRecord) => {
      toast({
        title: AUTOMATION_LABELS.executed,
        description: runRecord?.matched
          ? interpolate(AUTOMATION_LABELS.matched, { count: String(runRecord.matched) })
          : AUTOMATION_LABELS.noMatch,
        tone: "success",
      });
      void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.runs });
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => updateRule(id, { enabled }),
    onSuccess: invalidateRules,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteRule(id),
    onSuccess: () => {
      invalidateRules();
      toast({ title: AUTOMATION_LABELS.ruleDeleted, tone: "success" });
      setPendingDelete(null);
    },
  });

  const columns: DataTableColumn<WorkflowRule>[] = [
    {
      id: "name",
      header: AUTOMATION_LABELS.ruleName,
      cell: (rule) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{rule.name}</div>
          <div className="truncate font-mono text-xs text-muted">{rule.id}</div>
        </div>
      ),
      value: (rule) => `${rule.name} ${rule.id}`,
      sortable: true,
    },
    {
      id: "trigger",
      header: AUTOMATION_LABELS.trigger,
      cell: (rule) => <Badge tone="info">{TRIGGER_LABELS[rule.trigger] ?? rule.trigger}</Badge>,
      value: (rule) => rule.trigger,
      sortable: true,
    },
    {
      id: "enabled",
      header: AUTOMATION_LABELS.enabled,
      cell: (rule) => (
        <Switch
          checked={Boolean(rule.enabled)}
          disabled={!canManage || toggle.isPending}
          label={rule.enabled ? common("states.online") : common("states.offline")}
          onCheckedChange={(enabled) => toggle.mutate({ id: rule.id, enabled })}
        />
      ),
      value: (rule) => (rule.enabled ? "enabled" : "disabled"),
    },
    {
      id: "updatedAt",
      header: AUTOMATION_LABELS.lastUpdated,
      cell: (rule) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(rule.updatedAt, locale)}
        </span>
      ),
      value: (rule) => rule.updatedAt,
      sortable: true,
    },
    {
      id: "actions",
      header: AUTOMATION_LABELS.actionsColumn,
      align: "right",
      cell: (rule) => (
        <div className="flex flex-wrap justify-end gap-2">
          {canManage ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              isPending={run.isPending}
              onClick={() => run.mutate(rule.id)}
              aria-label={`${AUTOMATION_LABELS.runNow} ${rule.name}`}
            >
              {AUTOMATION_LABELS.runNow}
            </Button>
          ) : null}
          {canManage ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onEdit(rule)}
              aria-label={`${common("actions.edit")} ${rule.name}`}
            >
              {common("actions.edit")}
            </Button>
          ) : null}
          {canManage ? (
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() => setPendingDelete(rule)}
              aria-label={`${common("actions.delete")} ${rule.name}`}
            >
              {common("actions.delete")}
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <section className="panel" id="automation-rules-table">
      <div className="panel-header">
        <h2 className="section-title">{AUTOMATION_LABELS.rules}</h2>
        <div className="toolbar">
          {canManage ? (
            <Button type="button" size="sm" onClick={onNew}>
              {AUTOMATION_LABELS.newRule}
            </Button>
          ) : null}
          <span className="text-xs text-muted tabular-nums">
            {visible.length} / {rules.length}
          </span>
        </div>
      </div>
      <div className="panel-body">
        <RecordTable<WorkflowRule>
          rows={visible}
          columns={columns}
          getRowId={(rule) => rule.id}
          ariaLabel={AUTOMATION_LABELS.rules}
          isLoading={rulesQuery.isLoading}
          isError={rulesQuery.isError}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={common("actions.search")}
          filters={[
            {
              id: "trigger",
              label: AUTOMATION_LABELS.trigger,
              value: trigger,
              onChange: setTrigger,
              options: [
                { label: AUTOMATION_LABELS.allTriggers, value: "all" },
                ...WORKFLOW_TRIGGERS.map((value) => ({
                  label: TRIGGER_LABELS[value],
                  value,
                })),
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
        title={AUTOMATION_LABELS.confirmRuleDelete}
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
    </section>
  );
}

export default RulesPanel;
