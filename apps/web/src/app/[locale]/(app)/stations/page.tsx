"use client";

import { useTranslations } from "next-intl";
import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import StationsPanel from "@/components/advanced/StationsPanel";

export default function StationsPage() {
  const t = useTranslations();

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader title={t("nav.stations")} subtitle={t("business.stations.subtitle")} />
      <StationsPanel />
    </div>
  );
}
