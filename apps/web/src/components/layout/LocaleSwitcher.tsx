"use client";

import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
} from "@restaurant-pos/ui";
import { ChevronDown, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/cn";
import { applyWebLocale } from "@/lib/locale";

export default function LocaleSwitcher({
  className = "control-input w-full min-w-0 sm:w-44",
  iconOnly = false,
}: {
  className?: string;
  iconOnly?: boolean;
}) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("languages");

  return (
    <Dropdown
      placement="bottom-end"
      selectionMode="single"
      selectedKeys={new Set([locale])}
      onSelectionChange={(keys) => {
        const selected = Array.from(keys)[0];
        if (!selected || String(selected) === locale) return;
        const nextLocale = String(selected);
        // Persist the locale for non-route consumers, then use the locale-aware
        // router so history/back-forward remain consistent.
        applyWebLocale(nextLocale, { updateUrl: false });
        router.replace(pathname, { locale: nextLocale });
      }}
    >
      <DropdownTrigger
        aria-label={`${t("label")}: ${t(locale)}`}
        title={t(locale)}
        className={cn(
          "inline-flex items-center justify-center gap-2",
          iconOnly
            ? "btn-ghost size-11 shrink-0 px-0"
            : "control-input w-full min-w-0 justify-between sm:w-44",
          className,
        )}
      >
        {iconOnly ? (
          <Languages size={18} aria-hidden />
        ) : (
          <>
            <span className="min-w-0 truncate">{t(locale)}</span>
            <ChevronDown size={14} aria-hidden className="shrink-0" />
          </>
        )}
      </DropdownTrigger>
      <DropdownContent label={t("label")}>
        {routing.locales.map((option) => (
          <DropdownItem key={option} id={option}>
            {t(option)}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}
