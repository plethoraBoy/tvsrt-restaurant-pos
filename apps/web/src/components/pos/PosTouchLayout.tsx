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
        "flex h-full min-h-0 flex-col gap-4 text-foreground",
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
        "inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-sidebar-border bg-sidebar-active px-0 text-xs font-semibold text-sidebar-foreground transition-colors hover:bg-sidebar-active/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:h-10 sm:w-auto sm:px-3",
        mode === "touch" && "min-h-14 px-4 text-sm max-sm:min-h-11 max-sm:px-0 max-sm:text-xs",
      )}
    >
      <Hand size={mode === "touch" ? 18 : 16} aria-hidden />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
