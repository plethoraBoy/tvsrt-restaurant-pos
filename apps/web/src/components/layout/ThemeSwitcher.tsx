"use client";

import { ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@restaurant-pos/ui";
import { cn } from "@/lib/cn";
import { THEME_MODES, useThemeModeAuthority, type Theme } from "@/store/themeStore";

export default function ThemeSwitcher({
  className = "control-input w-full min-w-0 sm:w-44",
  iconOnly = false,
}: {
  className?: string;
  iconOnly?: boolean;
}) {
  const t = useTranslations("appearance");
  const { preference, resolvedMode, setPreference } = useThemeModeAuthority();
  const Icon = preference === "system" ? Monitor : resolvedMode === "dark" ? Moon : Sun;

  return (
    <Dropdown
      placement="bottom-end"
      selectionMode="single"
      selectedKeys={new Set([preference])}
      onSelectionChange={(keys) => {
        const next = Array.from(keys)[0];
        if (next) setPreference(next as Theme);
      }}
    >
      <DropdownTrigger
        aria-label={`${t("label")}: ${t(preference)}`}
        title={`${t("label")}: ${t(preference)}`}
        className={cn(
          "inline-flex items-center justify-center gap-2",
          iconOnly
            ? "btn-ghost size-11 shrink-0 px-0"
            : "control-input w-full min-w-0 justify-between sm:w-44",
          className,
        )}
      >
        {iconOnly ? (
          <Icon size={18} aria-hidden />
        ) : (
          <>
            <span className="min-w-0 truncate">{t(preference)}</span>
            <ChevronDown size={14} aria-hidden className="shrink-0" />
          </>
        )}
      </DropdownTrigger>
      <DropdownContent label={t("label")}>
        {THEME_MODES.map((mode) => (
          <DropdownItem key={mode} id={mode}>
            {t(mode)}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}
