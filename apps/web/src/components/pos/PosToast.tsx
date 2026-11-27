"use client";

import { CloseButton } from "@restaurant-pos/ui";
import { CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export type PosToastTone = "success" | "error" | "warning" | "info";

export interface PosToastMessage {
  id: number;
  tone: PosToastTone;
  text: string;
}

const toneClass: Record<PosToastTone, string> = {
  success: "pos-toast--success",
  error: "pos-toast--error",
  warning: "pos-toast--warning",
  info: "pos-toast--info",
};

const toneIcon: Record<PosToastTone, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: TriangleAlert,
  warning: TriangleAlert,
  info: Info,
};

/** POS action feedback uses the same component-scoped toast tokens as shared toasts. */
export default function PosToast({
  message,
  onDismiss,
}: {
  message: PosToastMessage | null;
  onDismiss: () => void;
}) {
  const t = useTranslations();
  if (!message) return null;

  const Icon = toneIcon[message.tone];

  return (
    <div
      className={cn(
        "pos-toast fixed bottom-5 right-5 z-[var(--z-toast)] flex max-w-[var(--toast-width)] items-center gap-3 border border-[var(--toast-border)] p-[var(--toast-padding)] text-sm font-semibold shadow-[var(--toast-shadow)]",
        toneClass[message.tone],
      )}
      data-tone={message.tone}
      role="status"
      aria-live="polite"
    >
      <Icon size={18} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">{message.text}</span>
      <CloseButton
        size="sm"
        label={t("common.actions.close")}
        onClick={onDismiss}
        className="shrink-0 opacity-[var(--toast-close-button)]"
      />
    </div>
  );
}
