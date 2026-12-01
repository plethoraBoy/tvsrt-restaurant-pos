import {
  ENTERPRISE_ITEM_BY_KEY,
  ENTERPRISE_REPORT_KEYS,
  ENTERPRISE_RESOURCE_KEYS,
  ENTERPRISE_SYSTEM_KEYS,
  type EnterpriseNavItem,
} from "@restaurant-pos/shared";
import { notFound } from "next/navigation";
import { MenuEngineeringWorkspace } from "@/components/menu/MenuEngineeringWorkspace";
import { EnterpriseReportWorkspace } from "@/components/enterprise/EnterpriseReportWorkspace";
import { EnterpriseResourceWorkspace } from "@/components/enterprise/EnterpriseResourceWorkspace";
import { EnterpriseSystemWorkspace } from "@/components/enterprise/EnterpriseSystemWorkspace";
import { resolveEnterpriseDescriptor } from "@/lib/enterprise/contract";

/** Next 16: dynamic segments arrive as a Promise and must be awaited. */
type EnterprisePageProps = {
  params: Promise<{ key: string }>;
};

/** Unknown keys remain request-renderable; the page guard returns 404 for them. */
export const dynamicParams = true;

const WORKSPACE_KEYS = [
  ...new Set([...ENTERPRISE_RESOURCE_KEYS, ...ENTERPRISE_REPORT_KEYS, ...ENTERPRISE_SYSTEM_KEYS]),
];

export function generateStaticParams() {
  return WORKSPACE_KEYS.map((key) => ({ key }));
}

function isWorkspaceDescriptor(descriptor: EnterpriseNavItem | undefined): descriptor is EnterpriseNavItem {
  return Boolean(
    descriptor &&
      (descriptor.surface === "resource" ||
        descriptor.surface === "report" ||
        descriptor.surface === "system"),
  );
}

export default async function EnterpriseWorkspacePage({ params }: EnterprisePageProps) {
  const { key } = await params;
  const descriptor = ENTERPRISE_ITEM_BY_KEY.get(key) ?? resolveEnterpriseDescriptor(key);
  if (!isWorkspaceDescriptor(descriptor)) notFound();
  if (descriptor.key === "menuEngineering") {
    return <MenuEngineeringWorkspace descriptor={descriptor} />;
  }

  switch (descriptor.surface) {
    case "resource":
      return <EnterpriseResourceWorkspace descriptor={descriptor} />;
    case "report":
      return <EnterpriseReportWorkspace descriptor={descriptor} />;
    case "system":
      return <EnterpriseSystemWorkspace descriptor={descriptor} />;
    default:
      return notFound();
  }
}
