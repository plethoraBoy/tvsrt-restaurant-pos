"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { useThemeModeAuthority } from "@/store/themeStore";

/** Compact, always-visible light/dark switch driven by the single mode authority. */
export default function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslations("appearance");
  const { preference, resolvedMode, setPreference } = useThemeModeAuthority();
  const nextMode = resolvedMode === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      onClick={() => setPreference(nextMode)}
      aria-label={t(nextMode)}
      aria-pressed={resolvedMode === "dark"}
      title={t(nextMode)}
      className={cn(
        "control-input inline-flex size-11 shrink-0 items-center justify-center p-0",
        className,
      )}
      data-theme-preference={preference}
    >
      {resolvedMode === "dark" ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
    </button>
  );
}
