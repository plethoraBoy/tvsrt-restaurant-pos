"use client";

import { useMemo, useState } from "react";
import { Badge, type DataTableColumn } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import RecordTable from "@/components/automation/RecordTable";
import { INTEGRATION_LABELS } from "./constants";
import { statusRows, type StatusRow } from "./helpers";
import type { IntegrationStatus } from "./types";

interface StatusTableProps {
  status: IntegrationStatus | undefined;
  isLoading: boolean;
  isError: boolean;
  title?: string;
}

export function StatusTable({
  status,
  isLoading,
  isError,
  title = INTEGRATION_LABELS.frameworkStatus,
}: StatusTableProps) {
  const common = useTranslations("common");
  const [search, setSearch] = useState("");
  const [state, setState] = useState("all");
  const rows = useMemo(() => statusRows(status), [status]);
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (state !== "all" && row.value.toLowerCase() !== state.toLowerCase()) return false;
      if (!term) return true;
      return `${row.area} ${row.value} ${row.detail}`.toLowerCase().includes(term);
    });
  }, [rows, search, state]);

  const columns: DataTableColumn<StatusRow>[] = [
    {
      id: "area",
      header: INTEGRATION_LABELS.provider,
      cell: (row) => <span className="font-medium text-foreground">{row.area}</span>,
      value: (row) => row.area,
      sortable: true,
    },
    {
      id: "value",
      header: INTEGRATION_LABELS.status,
      cell: (row) => (
        <Badge tone={row.value === INTEGRATION_LABELS.enabledState || row.value === INTEGRATION_LABELS.configured ? "success" : "neutral"}>
          {row.value}
        </Badge>
      ),
      value: (row) => row.value,
    },
    {
      id: "detail",
      header: INTEGRATION_LABELS.details,
      cell: (row) => (
        <span className="block max-w-96 truncate text-xs text-muted">{row.detail || "—"}</span>
      ),
      value: (row) => row.detail,
    },
  ];

  return (
    <section className="panel" id="integration-status-table">
      <div className="panel-header">
        <h2 className="section-title">{title}</h2>
        <span className="text-xs text-muted tabular-nums">
          {visible.length} / {rows.length}
        </span>
      </div>
      <div className="panel-body">
        <RecordTable<StatusRow>
          rows={visible}
          columns={columns}
          getRowId={(row) => row.id}
          ariaLabel={title}
          isLoading={isLoading}
          isError={isError}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={common("actions.search")}
          filters={[
            {
              id: "state",
              label: INTEGRATION_LABELS.status,
              value: state,
              onChange: setState,
              options: [
                { label: INTEGRATION_LABELS.allStatuses, value: "all" },
                { label: INTEGRATION_LABELS.enabledState, value: INTEGRATION_LABELS.enabledState },
                { label: INTEGRATION_LABELS.disabledState, value: INTEGRATION_LABELS.disabledState },
                { label: INTEGRATION_LABELS.configured, value: INTEGRATION_LABELS.configured },
              ],
            },
          ]}
        />
      </div>
    </section>
  );
}

export default StatusTable;
