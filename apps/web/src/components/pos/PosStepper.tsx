"use client";

import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export interface PosStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  largeControls?: boolean;
}

export default function PosStepper({
  value,
  onChange,
  min = 1,
  largeControls = false,
}: PosStepperProps) {
  const t = useTranslations();

  const buttonClass = cn(
    "grid shrink-0 place-items-center rounded-[var(--radius-sm)] text-primary transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20",
    largeControls ? "size-12" : "size-8",
  );

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-[var(--radius-md)] border border-line bg-surface p-0.5",
        largeControls && "p-1",
      )}
      role="group"
      aria-label={t("common.labels.quantity")}
    >
      <button
        type="button"
        className={buttonClass}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={t("pos.stepper.decrease", { defaultValue: "Decrease quantity" })}
      >
        <Minus size={largeControls ? 18 : 16} aria-hidden />
      </button>
      <output
        className={cn(
          "min-w-8 text-center font-semibold tabular-nums",
          largeControls ? "text-base" : "text-sm",
        )}
        aria-live="polite"
      >
        {value}
      </output>
      <button
        type="button"
        className={buttonClass}
        onClick={() => onChange(value + 1)}
        aria-label={t("pos.stepper.increase", { defaultValue: "Increase quantity" })}
      >
        <Plus size={largeControls ? 18 : 16} aria-hidden />
      </button>
    </div>
  );
}
