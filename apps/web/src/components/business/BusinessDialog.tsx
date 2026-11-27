"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@restaurant-pos/ui";
import { DialogActions } from "@/components/common/DialogActions";

interface BusinessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  closeLabel: string;
  cancelLabel: string;
  confirmLabel: string;
  onConfirm: () => void;
  confirmDisabled?: boolean;
  confirmTone?: "primary" | "danger";
  children: ReactNode;
}

export function BusinessDialog({
  open,
  onOpenChange,
  title,
  closeLabel,
  cancelLabel,
  confirmLabel,
  onConfirm,
  confirmDisabled = false,
  confirmTone = "primary",
  children,
}: BusinessDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={closeLabel}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">{children}</div>
        <DialogActions
          cancelLabel={cancelLabel}
          confirmLabel={confirmLabel}
          onCancel={() => onOpenChange(false)}
          onConfirm={onConfirm}
          disabled={confirmDisabled}
          confirmTone={confirmTone}
        />
      </DialogContent>
    </Dialog>
  );
}
