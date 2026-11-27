"use client";

import { useTranslations } from "next-intl";
import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import WastePanel from "@/components/advanced/WastePanel";

export default function WastePage() {
  const t = useTranslations();

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader title={t("nav.waste")} subtitle={t("business.waste.subtitle")} />
      <WastePanel />
    </div>
  );
}
