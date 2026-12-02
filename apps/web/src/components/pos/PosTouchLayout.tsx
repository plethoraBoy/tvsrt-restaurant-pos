"use client";

import { Hand } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

import { usePosLayoutStore } from "@/lib/pos/layoutStore";

/** Wraps the terminal so tests and CSS can observe the active layout mode. */
export function PosTouchLayoutFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const mode = usePosLayoutStore((state) => state.mode);

  return (
    <div
      data-pos-layout={mode}
      className={cn(
        "flex h-full min-h-0 flex-col gap-4 text-[var(--foreground)]",
        mode === "touch" && "gap-5 text-base sm:text-lg",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function TouchLayoutToggle() {
  const t = useTranslations();
  const mode = usePosLayoutStore((state) => state.mode);
  const toggle = usePosLayoutStore((state) => state.toggle);
  const label =
    mode === "touch"
      ? t("pos.layout.disable", { defaultValue: "Standard layout" })
      : t("pos.layout.enable", { defaultValue: "Touch layout" });

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={mode === "touch"}
      aria-label={label}
      title={label}
      className={cn(
        "btn-secondary h-9 shrink-0 gap-2 px-3 text-xs",
        mode === "touch" && "min-h-14 border-[var(--primary)]/40 bg-[var(--primary-subtle)] text-[var(--primary)]",
      )}
    >
      <Hand size={15} aria-hidden />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
