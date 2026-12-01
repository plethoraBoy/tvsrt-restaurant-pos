import React from "react";
import {
  ENTERPRISE_ITEM_BY_KEY,
  ENTERPRISE_REPORT_KEYS,
  ENTERPRISE_RESOURCE_KEYS,
  ENTERPRISE_SYSTEM_KEYS,
  type EnterpriseNavItem,
} from "@restaurant-pos/shared";
import { EnterpriseReportWorkspace } from "@/components/enterprise/EnterpriseReportWorkspace";
import { EnterpriseResourceWorkspace } from "@/components/enterprise/EnterpriseResourceWorkspace";
import { EnterpriseSystemWorkspace } from "@/components/enterprise/EnterpriseSystemWorkspace";
import { resolveEnterpriseDescriptor } from "@/lib/enterprise/contract";
import { MenuEngineeringWorkspace } from "@/components/menu/MenuEngineeringWorkspace";

const WORKSPACE_KEYS = new Set([
  ...ENTERPRISE_RESOURCE_KEYS,
  ...ENTERPRISE_REPORT_KEYS,
  ...ENTERPRISE_SYSTEM_KEYS,
]);

function isWorkspace(descriptor: EnterpriseNavItem | undefined): descriptor is EnterpriseNavItem {
  return Boolean(descriptor && WORKSPACE_KEYS.has(descriptor.key));
}

export function EnterpriseWorkspace({ descriptorKey }: { descriptorKey: string }) {
  const descriptor = ENTERPRISE_ITEM_BY_KEY.get(descriptorKey) ?? resolveEnterpriseDescriptor(descriptorKey);
  if (!isWorkspace(descriptor)) {
    return <p className="p-6 text-sm text-muted-foreground">Unknown enterprise workspace.</p>;
  }
  if (descriptor.key === "menuEngineering") {
    return <MenuEngineeringWorkspace descriptor={descriptor} />;
  }
  if (descriptor.surface === "resource") return <EnterpriseResourceWorkspace descriptor={descriptor} />;
  if (descriptor.surface === "report") return <EnterpriseReportWorkspace descriptor={descriptor} />;
  if (descriptor.surface === "system") return <EnterpriseSystemWorkspace descriptor={descriptor} />;
  return <p className="p-6 text-sm text-muted-foreground">Unsupported workspace.</p>;
}
