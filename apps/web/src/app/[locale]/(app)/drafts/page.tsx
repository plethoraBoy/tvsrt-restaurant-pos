"use client";

import { useTranslations } from "next-intl";
import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import DraftsPanel from "@/components/advanced/DraftsPanel";

export default function DraftsPage() {
  const t = useTranslations();

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader title={t("nav.drafts")} subtitle={t("business.drafts.subtitle")} />
      <DraftsPanel />
    </div>
  );
}
