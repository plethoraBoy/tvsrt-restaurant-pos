import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import AutomationWorkspace from "@/components/automation/AutomationWorkspace";
import { AUTOMATION_LABELS } from "@/components/automation/constants";

export default function AutomationPage() {
  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader
        title={AUTOMATION_LABELS.title}
        subtitle={AUTOMATION_LABELS.subtitle}
      />
      <AutomationWorkspace />
    </div>
  );
}
