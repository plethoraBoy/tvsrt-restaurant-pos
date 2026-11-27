"use client";

import { useTranslations } from "next-intl";
import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import BusinessSettingsPanel from "@/components/advanced/BusinessSettingsPanel";

export default function BusinessSettingsPage() {
  const t = useTranslations();

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader title={t("nav.businessSettings")} subtitle={t("business.settings.subtitle")} />
      <BusinessSettingsPanel />
    </div>
  );
}
