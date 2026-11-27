"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@restaurant-pos/ui";
import { Link } from "@/i18n/navigation";
import { safeInternalHref, useThemeBuilderStore } from "@/store/themeBuilderStore";

export default function CustomSections() {
  const t = useTranslations("themeBuilder.sections");
  const sections = useThemeBuilderStore((state) => state.config.sections);
  const visibleSections = sections.filter((section) => section.visible);

  if (visibleSections.length === 0) return null;

  return (
    <>
      {visibleSections.map((section) => {
        const href = safeInternalHref(section.href);
        const label = section.title.trim() || t("newTitle");

        return (
          <section
            key={section.id}
            id={`custom-${section.id}`}
            className="panel scroll-mt-24"
          >
            <div className="panel-header">
              <div className="min-w-0">
                <Badge tone="neutral" variant="outline" className="mb-1">
                  {t("dashboardBadge")}
                </Badge>
                <h2 className="section-title truncate">{label}</h2>
              </div>
              {href && section.linkLabel.trim() ? (
                <Link href={href} className="btn-secondary">
                  {section.linkLabel.trim()}
                </Link>
              ) : null}
            </div>
            {section.body.trim() ? (
              <div className="panel-body">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted">
                  {section.body}
                </p>
              </div>
            ) : null}
          </section>
        );
      })}
    </>
  );
}
