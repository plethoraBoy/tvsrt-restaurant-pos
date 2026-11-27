"use client";

import { CheckCircle2, Info, Minus, Plus, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export type ToastTone = "success" | "error" | "info";

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  text: string;
}

const toneStyles: Record<ToastTone, string> = {
  success: "border-l-success",
  error: "border-l-danger",
  info: "border-l-info",
};

export function Toast({
  message,
  onDismiss,
}: {
  message: ToastMessage | null;
  onDismiss: () => void;
}) {
  const t = useTranslations("a11y");
  if (!message) return null;
  const Icon =
    message.tone === "success" ? CheckCircle2 : message.tone === "error" ? TriangleAlert : Info;

  return (
    <div
      className={cn(
        "fixed bottom-5 right-5 z-[var(--z-toast)] flex max-w-[var(--layout-toast-compact-max-width)] items-center gap-3 rounded-[var(--radius-lg)] border border-line border-l-4 bg-card px-4 py-3 text-foreground shadow-card",
        toneStyles[message.tone],
      )}
      role="status"
      aria-live="polite"
    >
      <Icon size={18} aria-hidden className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 text-sm font-medium">{message.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("dismiss", { defaultValue: "Dismiss" })}
        className="btn-ghost size-8 shrink-0 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  compact = false,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  compact?: boolean;
}) {
  const t = useTranslations("a11y");
  const buttonClass = cn(
    "grid shrink-0 place-items-center rounded-[var(--radius-sm)] text-primary transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20",
    compact ? "size-7" : "size-9",
  );

  return (
    <div className="inline-flex items-center rounded-[var(--radius-md)] border border-line bg-surface p-0.5">
      <button
        type="button"
        className={buttonClass}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={t("decreaseQuantity", { defaultValue: "Decrease quantity" })}
      >
        <Minus size={compact ? 14 : 16} aria-hidden />
      </button>
      <span
        className={cn(
          "min-w-6 text-center font-semibold tabular-nums",
          compact && "text-xs",
        )}
      >
        {value}
      </span>
      <button
        type="button"
        className={buttonClass}
        onClick={() => onChange(value + 1)}
        aria-label={t("increaseQuantity", { defaultValue: "Increase quantity" })}
      >
        <Plus size={compact ? 14 : 16} aria-hidden />
      </button>
    </div>
  );
}

export function ItemCount({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="status-badge status-success absolute right-2 top-2 z-10 min-w-6 justify-center px-1.5 tabular-nums">
      {count}
    </span>
  );
}
