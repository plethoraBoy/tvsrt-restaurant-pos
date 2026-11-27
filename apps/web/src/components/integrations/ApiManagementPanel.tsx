"use client";

import { Button, Card, CardContent, CardHeader, CardTitle } from "@restaurant-pos/ui";
import { Link } from "@/i18n/navigation";
import { ConnectionsPanel } from "./ConnectionsPanel";
import { INTEGRATION_LABELS } from "./constants";

interface ApiManagementPanelProps {
  canView: boolean;
  canManage: boolean;
}

export function ApiManagementPanel({ canView, canManage }: ApiManagementPanelProps) {
  return (
    <div className="space-y-4" id="integration-api-management">
      <Card>
        <CardHeader>
          <CardTitle>{INTEGRATION_LABELS.apiManagement}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-sm text-muted">{INTEGRATION_LABELS.apiCatalogHelp}</p>
          <Button asChild type="button" variant="outline">
            <Link href="/admin/backend">{INTEGRATION_LABELS.apiCatalog}</Link>
          </Button>
        </CardContent>
      </Card>
      <ConnectionsPanel canView={canView} canManage={canManage} title={INTEGRATION_LABELS.connections} />
    </div>
  );
}

export default ApiManagementPanel;
