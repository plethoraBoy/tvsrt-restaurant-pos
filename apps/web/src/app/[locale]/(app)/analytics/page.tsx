"use client";

import { useTranslations } from "next-intl";
import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import AnalyticsPanels from "@/components/advanced/AnalyticsPanels";

export default function AnalyticsPage() {
  const t = useTranslations();

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader title={t("nav.analytics")} subtitle={t("business.analytics.subtitle")} />
      <AnalyticsPanels />
    </div>
  );
}
