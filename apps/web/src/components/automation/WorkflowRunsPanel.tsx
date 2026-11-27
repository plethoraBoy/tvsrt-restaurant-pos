"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  useToast,
  type DataTableColumn,
} from "@restaurant-pos/ui";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { AUTOMATION_KEYS, retryWorkflowRun } from "./api";
import { AUTOMATION_LABELS } from "./constants";
import { filterRuns, formatTimestamp, jsonText, text } from "./helpers";
import { useRules, useWorkflowRuns } from "./hooks";
import RecordTable from "./RecordTable";
import type { WorkflowRun } from "./types";

interface WorkflowRunsPanelProps {
  canView: boolean;
  canManage: boolean;
  failedOnly?: boolean;
}

const STATUS_OPTIONS = [
  { label: AUTOMATION_LABELS.allStatuses, value: "all" },
  { label: "SUCCESS", value: "SUCCESS" },
  { label: "FAILED", value: "FAILED" },
  { label: "RUNNING", value: "RUNNING" },
];

export function WorkflowRunsPanel({
  canView,
  canManage,
  failedOnly = false,
}: WorkflowRunsPanelProps) {
  const common = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const runsQuery = useWorkflowRuns(canView, failedOnly ? "FAILED" : undefined);
  const rulesQuery = useRules(canView);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(failedOnly ? "FAILED" : "all");
  const [ruleId, setRuleId] = useState("all");
  const [pendingRetry, setPendingRetry] = useState<WorkflowRun | null>(null);

  const runs = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);
  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const visible = useMemo(
    () => filterRuns(runs, search, status, ruleId),
    [runs, search, status, ruleId],
  );
  const ruleName = (id: string) => rules.find((rule) => rule.id === id)?.name ?? id;

  const retry = useMutation({
    mutationFn: (id: string) => retryWorkflowRun(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.runs });
      setPendingRetry(null);
      toast({ title: AUTOMATION_LABELS.retryQueued, tone: "success" });
    },
  });

  const columns: DataTableColumn<WorkflowRun>[] = [
    {
      id: "id",
      header: AUTOMATION_LABELS.runId,
      cell: (run) => <span className="font-mono text-xs text-foreground">{run.id}</span>,
      value: (run) => run.id,
      sortable: true,
    },
    {
      id: "rule",
      header: AUTOMATION_LABELS.rule,
      cell: (run) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{ruleName(run.ruleId)}</div>
          <div className="truncate font-mono text-xs text-muted">{run.ruleId}</div>
        </div>
      ),
      value: (run) => `${ruleName(run.ruleId)} ${run.ruleId}`,
    },
    {
      id: "status",
      header: AUTOMATION_LABELS.status,
      cell: (run) => {
        const failed = run.status.toUpperCase() === "FAILED";
        return <Badge tone={failed ? "danger" : "success"}>{run.status}</Badge>;
      },
      value: (run) => run.status,
      sortable: true,
    },
    {
      id: "matched",
      header: AUTOMATION_LABELS.matchedLabel,
      cell: (run) => (
        <Badge tone={run.matched ? "info" : "neutral"}>
          {run.matched ? AUTOMATION_LABELS.enabled : common("actions.no")}
        </Badge>
      ),
      value: (run) => (run.matched ? "yes" : "no"),
    },
    {
      id: "createdAt",
      header: AUTOMATION_LABELS.lastRun,
      cell: (run) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(run.createdAt, locale)}
        </span>
      ),
      value: (run) => run.createdAt,
      sortable: true,
    },
    {
      id: "finishedAt",
      header: AUTOMATION_LABELS.finishedAt,
      cell: (run) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(run.finishedAt, locale)}
        </span>
      ),
      value: (run) => run.finishedAt ?? "",
    },
    {
      id: "details",
      header: AUTOMATION_LABELS.details,
      cell: (run) => (
        <span className="line-clamp-1 text-xs text-muted">
          {run.error ? text(run.error) : jsonText(run.details)}
        </span>
      ),
      value: (run) => (run.error ? text(run.error) : jsonText(run.details)),
    },
    {
      id: "actions",
      header: AUTOMATION_LABELS.actionsColumn,
      align: "right",
      cell: (run) =>
        canManage && run.status.toUpperCase() === "FAILED" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPendingRetry(run)}
            aria-label={`${AUTOMATION_LABELS.retry} ${run.id}`}
          >
            {common("actions.retry")}
          </Button>
        ) : null,
    },
  ];

  return (
    <section className="panel" id={failedOnly ? "automation-failed-jobs-table" : "automation-runs-table"}>
      <div className="panel-header">
        <h2 className="section-title">
          {failedOnly ? AUTOMATION_LABELS.failedJobs : AUTOMATION_LABELS.executionHistory}
        </h2>
        <span className="text-xs text-muted tabular-nums">
          {visible.length} / {runs.length}
        </span>
      </div>
      <div className="panel-body">
        <RecordTable<WorkflowRun>
          rows={visible}
          columns={columns}
          getRowId={(run) => run.id}
          ariaLabel={failedOnly ? AUTOMATION_LABELS.failedJobs : AUTOMATION_LABELS.executionHistory}
          isLoading={runsQuery.isLoading || rulesQuery.isLoading}
          isError={runsQuery.isError || rulesQuery.isError}
          search={search}
          onSearchChange={setSearch}
          filters={[
            {
              id: "status",
              label: AUTOMATION_LABELS.status,
              value: status,
              onChange: setStatus,
              options: STATUS_OPTIONS,
            },
            {
              id: "rule",
              label: AUTOMATION_LABELS.rule,
              value: ruleId,
              onChange: setRuleId,
              options: [
                { label: AUTOMATION_LABELS.allStatuses, value: "all" },
                ...rules.map((rule) => ({ label: rule.name, value: rule.id })),
              ],
            },
          ]}
        />
      </div>

      <ConfirmationDialog
        open={pendingRetry !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRetry(null);
        }}
        onConfirm={() => (pendingRetry ? retry.mutateAsync(pendingRetry.id) : undefined)}
        title={AUTOMATION_LABELS.retry}
        description={pendingRetry?.error ?? pendingRetry?.id ?? ""}
        recordName={pendingRetry ? ruleName(pendingRetry.ruleId) : "—"}
        recordId={pendingRetry?.id ?? "—"}
        module={AUTOMATION_LABELS.title}
        level="normal"
        confirmLabel={common("actions.retry")}
        cancelLabel={common("actions.cancel")}
        closeLabel={common("actions.close")}
        loading={retry.isPending}
      />
    </section>
  );
}

export default WorkflowRunsPanel;
