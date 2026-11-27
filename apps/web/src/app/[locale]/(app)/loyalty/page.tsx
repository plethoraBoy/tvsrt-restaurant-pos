"use client";

import { useTranslations } from "next-intl";
import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import LoyaltyPanel from "@/components/advanced/LoyaltyPanel";

export default function LoyaltyPage() {
  const t = useTranslations();

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader title={t("nav.loyalty")} subtitle={t("business.loyalty.subtitle")} />
      <LoyaltyPanel />
    </div>
  );
}
