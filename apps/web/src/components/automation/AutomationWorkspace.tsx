"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@restaurant-pos/ui";
import AccessDenied from "@/components/advanced/AccessDenied";
import { setHash, useHash } from "@/hooks/useHash";
import { usePermissions } from "@/hooks/usePermissions";
import { AutomationDashboard } from "./AutomationDashboard";
import { ApprovalsPanel } from "./ApprovalsPanel";
import {
  AUTOMATION_LABELS,
  AUTOMATION_TAB_LABELS,
  AUTOMATION_TABS,
  type AutomationTab,
} from "./constants";
import { RulesPanel } from "./RulesPanel";
import { ScheduledTasksPanel } from "./ScheduledTasksPanel";
import { TriggersPanel } from "./TriggersPanel";
import { WorkflowBuilder } from "./WorkflowBuilder";
import { WorkflowRunsPanel } from "./WorkflowRunsPanel";
import type { WorkflowRule } from "./types";

export function AutomationWorkspace() {
  const hash = useHash();
  const { can } = usePermissions();
  const [builderRule, setBuilderRule] = useState<WorkflowRule | null>(null);

  const tab: AutomationTab = (AUTOMATION_TABS as readonly string[]).includes(hash)
    ? (hash as AutomationTab)
    : "dashboard";
  // Existing settings grants keep the workspace usable until the lead adds
  // dedicated automation permissions to the shared RBAC catalogue.
  const canView = can("settings.view") || can("automation.view");
  const canManage = canView && (can("settings.manage") || can("automation.manage"));
  const canDecide = canView && can("approvals.manage");

  if (!canView) return <AccessDenied />;

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setHash(value)}
      variant="secondary"
      align="start"
      className="summary-card-grid gap-4"
    >
      <TabsList label={AUTOMATION_LABELS.title}>
        {AUTOMATION_TABS.map((value) => (
          <TabsTrigger key={value} value={value}>
            {AUTOMATION_TAB_LABELS[value]}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="dashboard" id="dashboard" className="space-y-4">
        <AutomationDashboard canView={canView} />
      </TabsContent>
      <TabsContent value="builder" id="builder" className="space-y-4">
        <WorkflowBuilder
          key={builderRule?.id ?? "new"}
          canView={canView}
          canManage={canManage}
          rule={builderRule}
          onClearRule={() => setBuilderRule(null)}
          onLoadRule={setBuilderRule}
        />
      </TabsContent>
      <TabsContent value="approvals" id="approvals" className="space-y-4">
        <ApprovalsPanel canView={canView} canManage={canManage} canDecide={canDecide} />
      </TabsContent>
      <TabsContent value="scheduled-tasks" id="scheduled-tasks" className="space-y-4">
        <ScheduledTasksPanel canView={canView} canManage={canManage} />
      </TabsContent>
      <TabsContent value="rules" id="rules" className="space-y-4">
        <RulesPanel
          canView={canView}
          canManage={canManage}
          onEdit={(rule) => {
            setBuilderRule(rule);
            setHash("builder");
          }}
          onNew={() => {
            setBuilderRule(null);
            setHash("builder");
          }}
        />
      </TabsContent>
      <TabsContent value="triggers" id="triggers" className="space-y-4">
        <TriggersPanel canView={canView} />
      </TabsContent>
      <TabsContent value="execution-history" id="execution-history" className="space-y-4">
        <WorkflowRunsPanel canView={canView} canManage={canManage} />
      </TabsContent>
      <TabsContent value="failed-jobs" id="failed-jobs" className="space-y-4">
        <WorkflowRunsPanel canView={canView} canManage={canManage} failedOnly />
      </TabsContent>
    </Tabs>
  );
}

export default AutomationWorkspace;
