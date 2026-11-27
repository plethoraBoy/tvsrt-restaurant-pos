import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import { INTEGRATION_LABELS } from "@/components/integrations/constants";
import IntegrationWorkspace from "@/components/integrations/IntegrationWorkspace";

export default function IntegrationsPage() {
  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader
        title={INTEGRATION_LABELS.title}
        subtitle={INTEGRATION_LABELS.subtitle}
      />
      <IntegrationWorkspace />
    </div>
  );
}
