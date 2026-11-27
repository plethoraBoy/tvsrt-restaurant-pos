"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Field,
  Input,
  Select,
  Switch,
  TextArea,
  useToast,
  type DataTableColumn,
} from "@restaurant-pos/ui";
import { useLocale, useTranslations } from "next-intl";
import {
  AUTOMATION_KEYS,
  createRule,
  updateRule,
} from "./api";
import {
  AUTOMATION_LABELS,
  TRIGGER_LABELS,
  interpolate,
} from "./constants";
import {
  filterRules,
  formatTimestamp,
  jsonText,
  parseActions,
  parseConditions,
} from "./helpers";
import { useRules } from "./hooks";
import RecordTable from "./RecordTable";
import {
  SAFE_WORKFLOW_ACTIONS,
  WORKFLOW_TRIGGERS,
  type SafeWorkflowAction,
  type WorkflowRule,
  type WorkflowTrigger,
} from "./types";

interface WorkflowBuilderProps {
  canView: boolean;
  canManage: boolean;
  rule: WorkflowRule | null;
  onClearRule: () => void;
  onLoadRule: (rule: WorkflowRule) => void;
}

interface BuilderForm {
  name: string;
  description: string;
  trigger: WorkflowTrigger;
  conditions: string;
  actions: string;
  enabled: boolean;
}

function initialForm(rule: WorkflowRule | null): BuilderForm {
  return {
    name: rule?.name ?? "",
    description: rule?.description ?? "",
    trigger: rule?.trigger ?? WORKFLOW_TRIGGERS[0],
    conditions: jsonText(rule?.conditions ?? {}),
    actions: jsonText(rule?.actions ?? []),
    enabled: rule ? Boolean(rule.enabled) : true,
  };
}

function appendAction(current: string, action: SafeWorkflowAction): string {
  let parsed: unknown[] = [];
  try {
    const value: unknown = JSON.parse(current);
    if (Array.isArray(value)) parsed = value;
  } catch {
    parsed = [];
  }
  return JSON.stringify([...parsed, { type: action }], null, 2);
}

export function WorkflowBuilder({
  canView,
  canManage,
  rule,
  onClearRule,
  onLoadRule,
}: WorkflowBuilderProps) {
  const common = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const rulesQuery = useRules(canView);
  const [form, setForm] = useState<BuilderForm>(() => initialForm(rule));
  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryTrigger, setLibraryTrigger] = useState("all");

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const visibleRules = useMemo(
    () => filterRules(rules, librarySearch, libraryTrigger),
    [rules, librarySearch, libraryTrigger],
  );
  const conditions = parseConditions(form.conditions);
  const actions = parseActions(form.actions);
  const nameValid = form.name.trim().length > 0;
  const showErrors = !nameValid || !conditions.ok || !actions.ok;

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        trigger: form.trigger,
        conditions: conditions.ok ? conditions.value : {},
        actions: actions.ok ? actions.value : [],
        enabled: form.enabled,
      };
      return rule
        ? updateRule(rule.id, payload)
        : createRule(payload as Parameters<typeof createRule>[0]);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.rules });
      void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.runs });
      toast({ title: AUTOMATION_LABELS.ruleSaved, tone: "success" });
      setForm(initialForm(null));
      onClearRule();
    },
  });

  const libraryColumns: DataTableColumn<WorkflowRule>[] = [
    {
      id: "name",
      header: AUTOMATION_LABELS.ruleName,
      cell: (entry) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{entry.name}</div>
          <div className="truncate font-mono text-xs text-muted">{entry.id}</div>
        </div>
      ),
      value: (entry) => `${entry.name} ${entry.id}`,
    },
    {
      id: "trigger",
      header: AUTOMATION_LABELS.trigger,
      cell: (entry) => <Badge tone="info">{TRIGGER_LABELS[entry.trigger] ?? entry.trigger}</Badge>,
      value: (entry) => entry.trigger,
    },
    {
      id: "enabled",
      header: AUTOMATION_LABELS.enabled,
      cell: (entry) => (
        <Badge tone={entry.enabled ? "success" : "neutral"}>
          {entry.enabled ? common("states.online") : common("states.offline")}
        </Badge>
      ),
      value: (entry) => (entry.enabled ? "enabled" : "disabled"),
    },
    {
      id: "updatedAt",
      header: AUTOMATION_LABELS.lastUpdated,
      cell: (entry) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(entry.updatedAt, locale)}
        </span>
      ),
      value: (entry) => entry.updatedAt,
    },
    {
      id: "load",
      header: AUTOMATION_LABELS.actionsColumn,
      align: "right",
      cell: (entry) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canManage}
          onClick={() => onLoadRule(entry)}
        >
          {AUTOMATION_LABELS.load}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <section className="panel" id="automation-builder-form">
        <div className="panel-header">
          <h2 className="section-title">
            {rule ? AUTOMATION_LABELS.editRule : AUTOMATION_LABELS.newRule}
          </h2>
          {rule ? (
            <Button type="button" size="sm" variant="ghost" onClick={onClearRule}>
              {AUTOMATION_LABELS.newRule}
            </Button>
          ) : null}
        </div>
        <div className="panel-body space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Field
              label={AUTOMATION_LABELS.ruleName}
              htmlFor="automation-rule-name"
              required
            >
              <Input
                id="automation-rule-name"
                value={form.name}
                disabled={!canManage}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label={AUTOMATION_LABELS.trigger} htmlFor="automation-rule-trigger">
              <Select
                id="automation-rule-trigger"
                value={form.trigger}
                disabled={!canManage}
                options={WORKFLOW_TRIGGERS.map((value) => ({
                  id: value,
                  label: TRIGGER_LABELS[value],
                }))}
                onChange={(value) => setForm({ ...form, trigger: value as WorkflowTrigger })}
              />
            </Field>
            <Field
              label={AUTOMATION_LABELS.description}
              htmlFor="automation-rule-description"
              className="lg:col-span-2"
            >
              <TextArea
                id="automation-rule-description"
                value={form.description}
                disabled={!canManage}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            <Field
              label={AUTOMATION_LABELS.conditions}
              htmlFor="automation-rule-conditions"
              description={AUTOMATION_LABELS.conditionsHelp}
            >
              <TextArea
                id="automation-rule-conditions"
                className="font-mono text-xs"
                value={form.conditions}
                disabled={!canManage}
                onChange={(event) => setForm({ ...form, conditions: event.target.value })}
              />
            </Field>
            <Field
              label={AUTOMATION_LABELS.actions}
              htmlFor="automation-rule-actions"
              description={AUTOMATION_LABELS.actionsHelp}
            >
              <TextArea
                id="automation-rule-actions"
                className="font-mono text-xs"
                value={form.actions}
                disabled={!canManage}
                onChange={(event) => setForm({ ...form, actions: event.target.value })}
              />
            </Field>
          </div>

          <div className="flex flex-wrap gap-2">
            {SAFE_WORKFLOW_ACTIONS.map((action) => (
              <Button
                key={action}
                type="button"
                size="sm"
                variant="outline"
                disabled={!canManage}
                onClick={() => setForm({ ...form, actions: appendAction(form.actions, action) })}
              >
                {interpolate(AUTOMATION_LABELS.addAction, { action })}
              </Button>
            ))}
          </div>

          <Switch
            checked={form.enabled}
            disabled={!canManage}
            label={AUTOMATION_LABELS.enabled}
            onCheckedChange={(enabled) => setForm({ ...form, enabled })}
          />

          {showErrors ? (
            <ul className="list-disc space-y-1 pl-5 text-xs text-danger" role="alert">
              {!nameValid ? <li>{AUTOMATION_LABELS.nameRequired}</li> : null}
              {!conditions.ok ? <li>{AUTOMATION_LABELS.invalidConditions}</li> : null}
              {!actions.ok ? <li>{AUTOMATION_LABELS.invalidActions}</li> : null}
            </ul>
          ) : null}

          {canManage ? (
            <div className="toolbar">
              <Button
                type="button"
                isPending={save.isPending}
                disabled={!nameValid || !conditions.ok || !actions.ok}
                onClick={() => save.mutate()}
              >
                {common("actions.save")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setForm(initialForm(rule));
                  onClearRule();
                }}
              >
                {common("actions.cancel")}
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      <section className="panel" id="automation-builder-library">
        <div className="panel-header">
          <h2 className="section-title">{AUTOMATION_LABELS.savedRules}</h2>
          <span className="text-xs text-muted tabular-nums">
            {visibleRules.length} / {rules.length}
          </span>
        </div>
        <div className="panel-body">
          <RecordTable<WorkflowRule>
            rows={visibleRules}
            columns={libraryColumns}
            getRowId={(entry) => entry.id}
            ariaLabel={AUTOMATION_LABELS.savedRules}
            isLoading={rulesQuery.isLoading}
            isError={rulesQuery.isError}
            search={librarySearch}
            onSearchChange={setLibrarySearch}
            filters={[
              {
                id: "trigger",
                label: AUTOMATION_LABELS.trigger,
                value: libraryTrigger,
                onChange: setLibraryTrigger,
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
      </section>
    </div>
  );
}

export default WorkflowBuilder;
