"use client";

import { useLocale, useTranslations } from "next-intl";
import ThemeBuilder from "@/components/settings/ThemeBuilder";
import ThemeBuilderResponsivePreview from "@/components/settings/ThemeBuilderResponsivePreview";
import ThemeDesignerStudio from "@/components/settings/ThemeDesignerStudio";
import ThemePresetLibrary from "@/components/settings/ThemePresetLibrary";
import { builderLabel } from "@/components/settings/themeBuilderLabels";

export default function ThemeDesignerPage() {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <div className="mx-auto w-full max-w-[var(--layout-workspace-designer-max-width)] space-y-5">
      <header className="page-header">
        <div>
          <h1 className="page-title">{t("nav.themeDesigner")}</h1>
          <p className="mt-1 text-sm text-muted">{builderLabel(locale, "studio.description")}</p>
        </div>
      </header>
      <ThemeBuilder />
      <ThemeDesignerStudio />
      <ThemeBuilderResponsivePreview />
      <ThemePresetLibrary />
    </div>
  );
}
