"use client";

import { useMemo, useState } from "react";
import { Badge, Button, useToast, type DataTableColumn } from "@restaurant-pos/ui";
import { useLocale } from "next-intl";
import { setHash } from "@/hooks/useHash";
import { AUTOMATION_LABELS, TRIGGER_LABELS } from "./constants";
import {
  filterTriggerRows,
  formatTimestamp,
  triggerRows,
} from "./helpers";
import { useRules } from "./hooks";
import RecordTable from "./RecordTable";
import { WORKFLOW_TRIGGERS } from "./types";

interface TriggersPanelProps {
  canView: boolean;
}

type TriggerRow = ReturnType<typeof triggerRows>[number];

export function TriggersPanel({ canView }: TriggersPanelProps) {
  const locale = useLocale();
  const { toast } = useToast();
  const rulesQuery = useRules(canView);
  const [search, setSearch] = useState("");
  const [coverage, setCoverage] = useState("all");

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const rows = useMemo(() => triggerRows(rules, WORKFLOW_TRIGGERS), [rules]);
  const visible = useMemo(
    () => filterTriggerRows(rows, search, coverage),
    [rows, search, coverage],
  );

  const columns: DataTableColumn<TriggerRow>[] = [
    {
      id: "trigger",
      header: AUTOMATION_LABELS.trigger,
      cell: (row) => (
        <div className="min-w-0">
          <div className="font-medium text-foreground">{TRIGGER_LABELS[row.trigger]}</div>
          <div className="font-mono text-xs text-muted">{row.trigger}</div>
        </div>
      ),
      value: (row) => `${row.trigger} ${TRIGGER_LABELS[row.trigger]}`,
    },
    {
      id: "ruleCount",
      header: AUTOMATION_LABELS.ruleCount,
      cell: (row) => <span className="tabular-nums">{row.ruleCount}</span>,
      value: (row) => row.ruleCount,
      sortable: true,
      align: "right",
    },
    {
      id: "enabledCount",
      header: AUTOMATION_LABELS.enabledCount,
      cell: (row) => <span className="tabular-nums">{row.enabledCount}</span>,
      value: (row) => row.enabledCount,
      sortable: true,
      align: "right",
    },
    {
      id: "lastUpdated",
      header: AUTOMATION_LABELS.lastUpdated,
      cell: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(row.lastUpdated, locale)}
        </span>
      ),
      value: (row) => row.lastUpdated ?? "",
    },
    {
      id: "status",
      header: AUTOMATION_LABELS.status,
      cell: (row) => (
        <Badge tone={row.ruleCount ? "success" : "neutral"}>
          {row.ruleCount ? AUTOMATION_LABELS.withRules : AUTOMATION_LABELS.empty}
        </Badge>
      ),
      value: (row) => String(row.ruleCount),
    },
    {
      id: "actions",
      header: AUTOMATION_LABELS.actionsColumn,
      align: "right",
      cell: (row) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setHash("rules");
            toast({
              title: AUTOMATION_LABELS.rules,
              description: `${TRIGGER_LABELS[row.trigger]} · ${row.ruleCount}`,
              tone: "info",
            });
          }}
        >
          {AUTOMATION_LABELS.viewRules}
        </Button>
      ),
    },
  ];

  return (
    <section className="panel" id="automation-triggers-table">
      <div className="panel-header">
        <h2 className="section-title">{AUTOMATION_LABELS.trigger}</h2>
        <span className="text-xs text-muted tabular-nums">
          {visible.length} / {rows.length}
        </span>
      </div>
      <div className="panel-body">
        <RecordTable<TriggerRow>
          rows={visible}
          columns={columns}
          getRowId={(row) => row.id}
          ariaLabel={AUTOMATION_LABELS.trigger}
          isLoading={rulesQuery.isLoading}
          isError={rulesQuery.isError}
          search={search}
          onSearchChange={setSearch}
          filters={[
            {
              id: "coverage",
              label: AUTOMATION_LABELS.status,
              value: coverage,
              onChange: setCoverage,
              options: [
                { label: AUTOMATION_LABELS.allStatuses, value: "all" },
                { label: AUTOMATION_LABELS.withRules, value: "active" },
                { label: AUTOMATION_LABELS.empty, value: "empty" },
              ],
            },
          ]}
        />
      </div>
    </section>
  );
}

export default TriggersPanel;
