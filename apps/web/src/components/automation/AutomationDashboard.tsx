"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, type DataTableColumn } from "@restaurant-pos/ui";
import { useLocale } from "next-intl";
import { setHash } from "@/hooks/useHash";
import { AUTOMATION_LABELS } from "./constants";
import { approvalStatus, filterRuns, formatTimestamp, text } from "./helpers";
import { useApprovals, useRules, useScheduledTasks, useWorkflowRuns } from "./hooks";
import RecordTable from "./RecordTable";
import type { WorkflowRun } from "./types";

interface AutomationDashboardProps {
  canView: boolean;
}

export function AutomationDashboard({ canView }: AutomationDashboardProps) {
  const locale = useLocale();
  const rulesQuery = useRules(canView);
  const approvalsQuery = useApprovals(canView);
  const tasksQuery = useScheduledTasks(canView);
  const runsQuery = useWorkflowRuns(canView);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const approvals = useMemo(() => approvalsQuery.data ?? [], [approvalsQuery.data]);
  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const runs = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);
  const visibleRuns = useMemo(() => filterRuns(runs, search, status), [runs, search, status]);

  const cards = [
    {
      id: "rules",
      label: AUTOMATION_LABELS.rules,
      value: rules.length,
      target: "rules",
      tone: "info" as const,
    },
    {
      id: "approvals",
      label: AUTOMATION_LABELS.pendingApprovals,
      value: approvals.filter(
        (approval) => approvalStatus(approval).toUpperCase() === "PENDING",
      ).length,
      target: "approvals",
      tone: "warning" as const,
    },
    {
      id: "tasks",
      label: AUTOMATION_LABELS.scheduledTasks,
      value: tasks.length,
      target: "scheduled-tasks",
      tone: "success" as const,
    },
    {
      id: "failed",
      label: AUTOMATION_LABELS.failedRuns,
      value: runs.filter((run) => run.status.toUpperCase() === "FAILED").length,
      target: "failed-jobs",
      tone: "danger" as const,
    },
  ];

  const columns: DataTableColumn<WorkflowRun>[] = [
    {
      id: "createdAt",
      header: AUTOMATION_LABELS.lastRun,
      cell: (run) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(run.createdAt, locale)}
        </span>
      ),
      value: (run) => run.createdAt,
    },
    {
      id: "rule",
      header: AUTOMATION_LABELS.rule,
      cell: (run) => <span className="font-mono text-xs">{run.ruleId}</span>,
      value: (run) => run.ruleId,
    },
    {
      id: "status",
      header: AUTOMATION_LABELS.status,
      cell: (run) => (
        <Badge tone={run.status.toUpperCase() === "FAILED" ? "danger" : "success"}>
          {run.status}
        </Badge>
      ),
      value: (run) => run.status,
    },
    {
      id: "details",
      header: AUTOMATION_LABELS.details,
      cell: (run) => (
        <span className="line-clamp-1 text-xs text-muted">
          {run.error ? text(run.error) : `${AUTOMATION_LABELS.matchedLabel}: ${run.matched}`}
        </span>
      ),
      value: (run) => run.error ?? String(run.matched),
    },
  ];

  return (
    <div className="space-y-4" id="automation-dashboard">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.id} className="min-w-0">
            <CardHeader className="gap-1 p-4">
              <CardTitle className="text-xs font-semibold uppercase text-muted">
                {card.label}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-end justify-between gap-2 p-4 pt-0">
              <span className="text-2xl font-semibold tabular-nums text-foreground" data-testid={`automation-summary-${card.id}`}>
                {card.value}
              </span>
              <Button type="button" size="sm" variant="ghost" onClick={() => setHash(card.target)}>
                {AUTOMATION_LABELS.open}
              </Button>
            </CardContent>
            <Badge tone={card.tone} className="mx-4 mb-4 w-fit">
              {AUTOMATION_LABELS.live}
            </Badge>
          </Card>
        ))}
      </div>

      <section className="panel" id="automation-dashboard-activity">
        <div className="panel-header">
          <h2 className="section-title">{AUTOMATION_LABELS.recentActivity}</h2>
          <Button type="button" size="sm" variant="outline" onClick={() => setHash("execution-history")}>
            {AUTOMATION_LABELS.open}
          </Button>
        </div>
        <div className="panel-body">
          <RecordTable<WorkflowRun>
            rows={visibleRuns}
            columns={columns}
            getRowId={(run) => run.id}
            ariaLabel={AUTOMATION_LABELS.recentActivity}
            isLoading={
              rulesQuery.isLoading ||
              approvalsQuery.isLoading ||
              tasksQuery.isLoading ||
              runsQuery.isLoading
            }
            isError={
              rulesQuery.isError ||
              approvalsQuery.isError ||
              tasksQuery.isError ||
              runsQuery.isError
            }
            search={search}
            onSearchChange={setSearch}
            filters={[
              {
                id: "status",
                label: AUTOMATION_LABELS.status,
                value: status,
                onChange: setStatus,
                options: [
                  { label: AUTOMATION_LABELS.allStatuses, value: "all" },
                  { label: "SUCCESS", value: "SUCCESS" },
                  { label: "FAILED", value: "FAILED" },
                ],
              },
            ]}
          />
        </div>
      </section>
    </div>
  );
}

export default AutomationDashboard;
