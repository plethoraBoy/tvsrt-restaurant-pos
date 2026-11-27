"use client";

import { useTranslations } from "next-intl";
import AdvancedPageHeader from "@/components/advanced/AdvancedPageHeader";
import RecipesPanel from "@/components/advanced/RecipesPanel";

export default function RecipesPage() {
  const t = useTranslations();

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <AdvancedPageHeader title={t("nav.recipes")} subtitle={t("business.recipes.subtitle")} />
      <RecipesPanel />
    </div>
  );
}
