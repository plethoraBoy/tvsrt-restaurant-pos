"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@restaurant-pos/ui";
import AccessDenied from "@/components/advanced/AccessDenied";
import { setHash, useHash } from "@/hooks/useHash";
import { usePermissions } from "@/hooks/usePermissions";
import { ApiManagementPanel } from "./ApiManagementPanel";
import { ConnectionsPanel } from "./ConnectionsPanel";
import {
  INTEGRATION_LABELS,
  INTEGRATION_TAB_LABELS,
  INTEGRATION_TABS,
  TAB_PROVIDERS,
  type IntegrationTab,
} from "./constants";
import { IntegrationDashboard } from "./IntegrationDashboard";
import { IntegrationLogsPanel } from "./IntegrationLogsPanel";
import { WebhooksPanel } from "./WebhooksPanel";

export function IntegrationWorkspace() {
  const hash = useHash();
  const { can } = usePermissions();
  const tab: IntegrationTab = (INTEGRATION_TABS as readonly string[]).includes(hash)
    ? (hash as IntegrationTab)
    : "dashboard";
  // Existing settings grants keep the workspace usable until dedicated
  // integration permissions are added to the shared RBAC catalogue.
  const canView = can("settings.view") || can("integrations.view");
  const canManage = canView && (can("settings.manage") || can("integrations.manage"));

  if (!canView) return <AccessDenied />;

  const providerTabs = INTEGRATION_TABS.filter((value) => Boolean(TAB_PROVIDERS[value]) && value !== "webhooks");

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setHash(value)}
      variant="secondary"
      align="start"
      className="summary-card-grid gap-4"
    >
      <TabsList label={INTEGRATION_LABELS.title}>
        {INTEGRATION_TABS.map((value) => (
          <TabsTrigger key={value} value={value}>
            {INTEGRATION_TAB_LABELS[value]}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="dashboard" id="dashboard" className="space-y-4">
        <IntegrationDashboard canView={canView} />
      </TabsContent>
      {providerTabs.map((value) => (
        <TabsContent key={value} value={value} id={value} className="space-y-4">
          <ConnectionsPanel
            canView={canView}
            canManage={canManage}
            providers={TAB_PROVIDERS[value]}
            title={INTEGRATION_TAB_LABELS[value]}
            showProviderColumn={false}
          />
        </TabsContent>
      ))}
      <TabsContent value="api-management" id="api-management" className="space-y-4">
        <ApiManagementPanel canView={canView} canManage={canManage} />
      </TabsContent>
      <TabsContent value="webhooks" id="webhooks" className="space-y-4">
        <WebhooksPanel canView={canView} />
      </TabsContent>
      <TabsContent value="external-sync" id="external-sync" className="space-y-4">
        <ConnectionsPanel
          canView={canView}
          canManage={canManage}
          title={INTEGRATION_LABELS.externalSync}
          variant="sync"
        />
      </TabsContent>
      <TabsContent value="logs" id="logs" className="space-y-4">
        <IntegrationLogsPanel canView={canView} />
      </TabsContent>
    </Tabs>
  );
}

export default IntegrationWorkspace;
