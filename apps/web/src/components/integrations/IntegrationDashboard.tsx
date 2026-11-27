"use client";

import { useMemo } from "react";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@restaurant-pos/ui";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { useTranslations } from "next-intl";
import { setHash } from "@/hooks/useHash";
import { INTEGRATION_LABELS } from "./constants";
import { useConnections, useIntegrationLogs, useIntegrationStatus } from "./hooks";
import { IntegrationLogsPanel } from "./IntegrationLogsPanel";
import { StatusTable } from "./StatusTable";

interface IntegrationDashboardProps {
  canView: boolean;
}

export function IntegrationDashboard({ canView }: IntegrationDashboardProps) {
  const common = useTranslations("common");
  const statusQuery = useIntegrationStatus(canView);
  const connectionsQuery = useConnections(canView);
  const logsQuery = useIntegrationLogs(canView);

  const status = statusQuery.data;
  const connections = useMemo(() => connectionsQuery.data ?? [], [connectionsQuery.data]);
  const logs = useMemo(() => logsQuery.data ?? [], [logsQuery.data]);
  const failures = logs.filter((log) => log.status.toLowerCase().includes("fail")).length;

  const cards = [
    {
      id: "connections",
      label: INTEGRATION_LABELS.configuredConnections,
      value: connections.filter((connection) => connection.enabled).length,
      target: "external-sync",
      tone: "info" as const,
    },
    {
      id: "payments",
      label: INTEGRATION_LABELS.configuredPayments,
      value: status?.payments?.configured ? 1 : 0,
      target: "payment-gateways",
      tone: "success" as const,
    },
    {
      id: "whatsapp",
      label: INTEGRATION_LABELS.configuredWhatsapp,
      value: status?.whatsapp?.configured ? 1 : 0,
      target: "messaging",
      tone: "warning" as const,
    },
    {
      id: "failures",
      label: INTEGRATION_LABELS.syncFailures,
      value: failures,
      target: "logs",
      tone: "danger" as const,
    },
  ];

  const loading = statusQuery.isLoading || connectionsQuery.isLoading || logsQuery.isLoading;
  const error = statusQuery.isError || connectionsQuery.isError || logsQuery.isError;

  return (
    <div className="space-y-4" id="integration-dashboard">
      {loading ? <LoadingState label={common("states.loading")} /> : null}
      {error ? <ErrorState label={common("states.error")} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.id} className="min-w-0">
            <CardHeader className="gap-1 p-4">
              <CardTitle className="text-xs font-semibold uppercase text-muted">
                {card.label}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-end justify-between gap-2 p-4 pt-0">
              <span className="text-2xl font-semibold tabular-nums text-foreground" data-testid={`integration-summary-${card.id}`}>
                {card.value}
              </span>
              <Button type="button" size="sm" variant="ghost" onClick={() => setHash(card.target)}>
                {INTEGRATION_LABELS.open}
              </Button>
            </CardContent>
            <Badge tone={card.tone} className="mx-4 mb-4 w-fit">
              {INTEGRATION_LABELS.live}
            </Badge>
          </Card>
        ))}
      </div>

      <StatusTable
        status={status}
        isLoading={statusQuery.isLoading}
        isError={statusQuery.isError}
      />
      <IntegrationLogsPanel canView={canView} title={INTEGRATION_LABELS.recentActivity} />
    </div>
  );
}

export default IntegrationDashboard;
