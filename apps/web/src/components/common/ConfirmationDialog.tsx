"use client";

import { useCallback, useState } from "react";
import {
  AlertTriangle,
  Info,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@restaurant-pos/ui";
import { cn } from "@/lib/cn";

export type ConfirmationLevel = "normal" | "warning" | "critical";

const levelMeta: Record<
  ConfirmationLevel,
  { icon: LucideIcon; tone: "info" | "warning" | "danger"; impact: string; className: string }
> = {
  normal: {
    icon: Info,
    tone: "info",
    impact: "This record will be removed from the active workspace.",
    className: "border-info/40 bg-info/5 text-info",
  },
  warning: {
    icon: AlertTriangle,
    tone: "warning",
    impact: "Linked history remains, but this record will no longer be available for new transactions.",
    className: "border-warning/40 bg-warning/5 text-warning",
  },
  critical: {
    icon: ShieldAlert,
    tone: "danger",
    impact: "This action is permanent and cannot be undone. Existing transactions and audit history will be kept, but the record itself cannot be restored.",
    className: "border-danger/40 bg-danger/5 text-danger",
  },
};

export interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void | Promise<unknown>;
  /** Human-readable record label shown in the title and metadata block. */
  recordName: string;
  /** Stable identifier of the record being changed. */
  recordId: string;
  /** Business module the record belongs to (already translated by the caller). */
  module: string;
  level?: ConfirmationLevel;
  /** Overrides the default impact warning for the selected level. */
  impactWarning?: string;
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  closeLabel?: string;
  /** Disables confirmation while a parent mutation is already running. */
  loading?: boolean;
}

/**
 * Single destructive-action gate for the web app. Every delete/cancel/void/
 * refund/reset flow shows the record name, id and module plus a level-specific
 * impact warning before the caller's mutation is allowed to run.
 *
 * The inner body is keyed by `open` so transient submit state is reset by a
 * remount instead of a state-setting effect.
 */
export function ConfirmationDialog(props: ConfirmationDialogProps) {
  return <ConfirmationDialogBody key={props.open ? "open" : "closed"} {...props} />;
}

function ConfirmationDialogBody({
  open,
  onOpenChange,
  onConfirm,
  recordName,
  recordId,
  module,
  level = "normal",
  impactWarning,
  title,
  description,
  confirmLabel = "Confirm Delete",
  cancelLabel = "Cancel",
  closeLabel = "Close",
  loading = false,
}: ConfirmationDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const meta = levelMeta[level];
  const Icon = meta.icon;
  const busy = submitting || loading;

  const confirm = useCallback(async () => {
    if (busy) return;
    setSubmitting(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // The caller owns error reporting (toast/inline state); keep the dialog
      // open so the user can retry or cancel deliberately.
    } finally {
      setSubmitting(false);
    }
  }, [busy, onConfirm, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={closeLabel}
        showClose={!busy}
        className="max-w-lg"
        data-confirmation-level={level}
      >
        <DialogHeader>
          <DialogTitle>{title ?? `Delete ${recordName}?`}</DialogTitle>
          <DialogDescription>
            {description ?? "Review the record below before continuing."}
          </DialogDescription>
        </DialogHeader>

        <dl
          className="grid min-w-0 grid-cols-1 gap-2 rounded-[var(--radius-md)] border border-line bg-surface p-3 text-sm sm:grid-cols-3"
          data-testid="confirmation-record"
        >
          <div className="min-w-0">
            <dt className="eyebrow">Record</dt>
            <dd className="truncate font-medium text-foreground" data-testid="confirmation-record-name">
              {recordName}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="eyebrow">ID</dt>
            <dd className="truncate font-mono text-xs text-foreground" data-testid="confirmation-record-id">
              {recordId || "—"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="eyebrow">Module</dt>
            <dd className="truncate font-medium text-foreground" data-testid="confirmation-record-module">
              {module}
            </dd>
          </div>
        </dl>

        <div
          className={cn("flex min-w-0 items-start gap-3 rounded-[var(--radius-md)] border p-3", meta.className)}
          role="note"
          data-testid="confirmation-impact"
        >
          <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
          <div className="min-w-0 space-y-1">
            <Badge tone={meta.tone} variant="outline">
              {level === "critical" ? "Critical" : level === "warning" ? "Warning" : "Notice"}
            </Badge>
            <p className="text-sm font-medium">{impactWarning ?? meta.impact}</p>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={busy}
            className="w-full sm:w-auto sm:min-w-32"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => void confirm()}
            isPending={busy}
            disabled={busy}
            className="w-full sm:w-auto sm:min-w-40"
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ConfirmationDialog;
