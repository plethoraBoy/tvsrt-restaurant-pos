"use client";

import { useMemo, useState } from "react";
import { Badge, type DataTableColumn } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import RecordTable from "@/components/automation/RecordTable";
import { INTEGRATION_LABELS } from "./constants";
import { webhookRows, type WebhookRow } from "./helpers";
import { useIntegrationStatus } from "./hooks";
import { IntegrationLogsPanel } from "./IntegrationLogsPanel";
import { StatusTable } from "./StatusTable";

interface WebhooksPanelProps {
  canView: boolean;
}

export function WebhooksPanel({ canView }: WebhooksPanelProps) {
  const common = useTranslations("common");
  const statusQuery = useIntegrationStatus(canView);
  const [search, setSearch] = useState("");
  const [state, setState] = useState("all");
  const rows = useMemo(() => webhookRows(statusQuery.data), [statusQuery.data]);
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (state !== "all" && row.secretState.toLowerCase() !== state.toLowerCase()) return false;
      if (!term) return true;
      return `${row.provider} ${row.endpoint} ${row.secretState}`.toLowerCase().includes(term);
    });
  }, [rows, search, state]);

  const columns: DataTableColumn<WebhookRow>[] = [
    {
      id: "provider",
      header: INTEGRATION_LABELS.provider,
      cell: (row) => <span className="font-medium text-foreground">{row.provider}</span>,
      value: (row) => row.provider,
    },
    {
      id: "endpoint",
      header: INTEGRATION_LABELS.endpoint,
      cell: (row) => (
        <span className="block max-w-lg truncate font-mono text-xs text-foreground" title={row.endpoint}>
          {row.endpoint}
        </span>
      ),
      value: (row) => row.endpoint,
    },
    {
      id: "secret",
      header: INTEGRATION_LABELS.status,
      cell: (row) => (
        <Badge tone={row.secretState === INTEGRATION_LABELS.hasSecret ? "success" : "warning"}>
          {row.secretState}
        </Badge>
      ),
      value: (row) => row.secretState,
    },
  ];

  return (
    <div className="space-y-4" id="integration-webhooks">
      <StatusTable
        status={statusQuery.data}
        isLoading={statusQuery.isLoading}
        isError={statusQuery.isError}
      />
      <section className="panel" id="integration-webhook-endpoints">
        <div className="panel-header">
          <h2 className="section-title">{INTEGRATION_LABELS.webhookEndpoints}</h2>
          <span className="text-xs text-muted">{INTEGRATION_LABELS.webhookSignatureNote}</span>
        </div>
        <div className="panel-body">
          <RecordTable<WebhookRow>
            rows={visible}
            columns={columns}
            getRowId={(row) => row.id}
            ariaLabel={INTEGRATION_LABELS.webhookEndpoints}
            isLoading={statusQuery.isLoading}
            isError={statusQuery.isError}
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
                  { label: INTEGRATION_LABELS.hasSecret, value: INTEGRATION_LABELS.hasSecret },
                  { label: INTEGRATION_LABELS.noSecret, value: INTEGRATION_LABELS.noSecret },
                ],
              },
            ]}
          />
        </div>
      </section>
      <IntegrationLogsPanel canView={canView} webhookOnly title={INTEGRATION_LABELS.integrationLogs} />
    </div>
  );
}

export default WebhooksPanel;
