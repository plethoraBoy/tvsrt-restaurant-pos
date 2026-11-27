"use client";

import { useMemo, useState } from "react";
import { Badge, type DataTableColumn } from "@restaurant-pos/ui";
import { useLocale, useTranslations } from "next-intl";
import RecordTable from "@/components/automation/RecordTable";
import { INTEGRATION_LABELS } from "./constants";
import { filterLogs, formatTimestamp, isWebhookLog } from "./helpers";
import { useIntegrationLogs } from "./hooks";
import type { IntegrationLog } from "./types";

interface IntegrationLogsPanelProps {
  canView: boolean;
  webhookOnly?: boolean;
  title?: string;
}

export function IntegrationLogsPanel({
  canView,
  webhookOnly = false,
  title = INTEGRATION_LABELS.integrationLogs,
}: IntegrationLogsPanelProps) {
  const locale = useLocale();
  const common = useTranslations("common");
  const logsQuery = useIntegrationLogs(canView);
  const [search, setSearch] = useState("");
  const [provider, setProvider] = useState("all");
  const [status, setStatus] = useState("all");

  const logs = useMemo(() => logsQuery.data ?? [], [logsQuery.data]);
  const visible = useMemo(() => {
    const filtered = filterLogs(logs, search, provider, status);
    return webhookOnly ? filtered.filter(isWebhookLog) : filtered;
  }, [logs, search, provider, status, webhookOnly]);

  const columns: DataTableColumn<IntegrationLog>[] = [
    {
      id: "createdAt",
      header: INTEGRATION_LABELS.lastSync,
      cell: (log) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(log.createdAt, locale)}
        </span>
      ),
      value: (log) => log.createdAt,
      sortable: true,
    },
    {
      id: "provider",
      header: INTEGRATION_LABELS.provider,
      cell: (log) => <Badge tone="info">{log.provider}</Badge>,
      value: (log) => log.provider,
      sortable: true,
    },
    {
      id: "event",
      header: INTEGRATION_LABELS.event,
      cell: (log) => <span className="font-medium text-foreground">{log.event}</span>,
      value: (log) => log.event,
    },
    {
      id: "status",
      header: INTEGRATION_LABELS.status,
      cell: (log) => (
        <Badge tone={log.status.toLowerCase().includes("fail") ? "danger" : "success"}>
          {log.status}
        </Badge>
      ),
      value: (log) => log.status,
    },
    {
      id: "message",
      header: INTEGRATION_LABELS.message,
      cell: (log) => (
        <span className="block max-w-80 truncate text-xs text-muted" title={log.message}>
          {log.message}
        </span>
      ),
      value: (log) => log.message,
    },
    {
      id: "actor",
      header: INTEGRATION_LABELS.actor,
      cell: (log) => <span className="font-mono text-xs">{log.actorId ?? "—"}</span>,
      value: (log) => log.actorId ?? "",
    },
  ];

  return (
    <section className="panel" id={webhookOnly ? "integration-webhook-logs" : "integration-logs"}>
      <div className="panel-header">
        <h2 className="section-title">{title}</h2>
        <span className="text-xs text-muted tabular-nums">
          {visible.length} / {logs.length}
        </span>
      </div>
      <div className="panel-body">
        <RecordTable<IntegrationLog>
          rows={visible}
          columns={columns}
          getRowId={(log) => log.id}
          ariaLabel={title}
          isLoading={logsQuery.isLoading}
          isError={logsQuery.isError}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={common("actions.search")}
          filters={[
            {
              id: "provider",
              label: INTEGRATION_LABELS.provider,
              value: provider,
              onChange: setProvider,
              options: [
                { label: INTEGRATION_LABELS.allProviders, value: "all" },
                ...[...new Set(logs.map((log) => log.provider))].map((value) => ({
                  label: value,
                  value,
                })),
              ],
            },
            {
              id: "status",
              label: INTEGRATION_LABELS.status,
              value: status,
              onChange: setStatus,
              options: [
                { label: INTEGRATION_LABELS.allStatuses, value: "all" },
                ...[...new Set(logs.map((log) => log.status))].map((value) => ({
                  label: value,
                  value,
                })),
              ],
            },
          ]}
        />
      </div>
    </section>
  );
}

export default IntegrationLogsPanel;
