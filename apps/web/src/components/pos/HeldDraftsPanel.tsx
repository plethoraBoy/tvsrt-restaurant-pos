"use client";

import { localizedItemName } from "@restaurant-pos/pos-core";
import { ClipboardList, Play, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { cn } from "@/lib/cn";
import type { HeldOrderDraft } from "@/lib/pos/heldDrafts";

export interface HeldDraftsPanelProps {
  drafts: HeldOrderDraft[];
  locale: string;
  largeControls?: boolean;
  onResume: (draft: HeldOrderDraft) => void;
  onRemove: (draft: HeldOrderDraft) => void;
  hideHeader?: boolean;
  className?: string;
}

export default function HeldDraftsPanel({
  drafts,
  locale,
  largeControls = false,
  onResume,
  onRemove,
  hideHeader = false,
  className,
}: HeldDraftsPanelProps) {
  const t = useTranslations();
  const [pendingDraft, setPendingDraft] = useState<HeldOrderDraft | null>(null);

  const labelFor = (draft: HeldOrderDraft): string => {
    const firstLine = draft.snapshot.lines[0];
    return firstLine ? localizedItemName(firstLine, locale) : t("pos.held.title", { defaultValue: "Held orders" });
  };

  return (
    <>
      <section
        aria-label={t("pos.held.title", { defaultValue: "Held orders" })}
      className={cn("card flex min-h-0 flex-col", className)}
    >
      {!hideHeader && (
        <header className="panel-header shrink-0 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] bg-accent text-primary">
              <ClipboardList size={largeControls ? 18 : 16} aria-hidden />
            </span>
            <h2 className="section-title text-sm">
              {t("pos.held.title", { defaultValue: "Held orders" })}
            </h2>
          </div>
          <span className="status-badge status-info tabular-nums">{drafts.length}</span>
        </header>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto bg-surface p-3">
        {drafts.length === 0 ? (
          <div className="flex min-h-20 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-line bg-card p-4 text-center text-xs font-semibold text-muted">
            {t("pos.held.empty", { defaultValue: "No held orders" })}
          </div>
        ) : (
          <ul className="space-y-2">
            {drafts.map((draft) => {
              const label = labelFor(draft);
              const count = draft.snapshot.lines.reduce((sum, line) => sum + line.quantity, 0);
              return (
                <li
                  key={draft.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-line bg-card p-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{label}</div>
                    <div className="text-caption font-medium text-muted tabular-nums">
                      {t("pos.held.items", { count, defaultValue: "{count} items" })}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      className={cn(
                        "btn-primary shrink-0 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                        largeControls ? "size-12" : "size-9",
                      )}
                      onClick={() => onResume(draft)}
                      aria-label={t("pos.held.resumeDraft", {
                        label,
                        defaultValue: "Resume {label}",
                      })}
                      title={t("pos.held.resumeDraft", {
                        label,
                        defaultValue: "Resume {label}",
                      })}
                    >
                      <Play size={largeControls ? 18 : 16} aria-hidden />
                    </button>
                    <button
                      type="button"
                      className={cn(
                        "btn-ghost shrink-0 p-0 text-danger hover:bg-danger-bg hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                        largeControls ? "size-12" : "size-9",
                      )}
                      onClick={() => setPendingDraft(draft)}
                      aria-label={t("pos.held.removeDraft", {
                        label,
                        defaultValue: "Remove {label}",
                      })}
                      title={t("pos.held.removeDraft", {
                        label,
                        defaultValue: "Remove {label}",
                      })}
                    >
                      <Trash2 size={largeControls ? 18 : 16} aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      </section>

      <ConfirmationDialog
        open={pendingDraft !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDraft(null);
        }}
        onConfirm={() => {
          if (pendingDraft) onRemove(pendingDraft);
          setPendingDraft(null);
        }}
        title={t("pos.held.removeDraft", {
          label: pendingDraft ? labelFor(pendingDraft) : "",
          defaultValue: "Remove {label}",
        })}
        description={t("pos.held.title", { defaultValue: "Held orders" })}
        recordName={pendingDraft ? labelFor(pendingDraft) : "—"}
        recordId={pendingDraft?.id ?? "—"}
        module={t("pos.held.title", { defaultValue: "Held orders" })}
        level="warning"
        confirmLabel={t("common.actions.delete")}
        cancelLabel={t("common.actions.cancel")}
        closeLabel={t("common.actions.close")}
      />
    </>
  );
}
