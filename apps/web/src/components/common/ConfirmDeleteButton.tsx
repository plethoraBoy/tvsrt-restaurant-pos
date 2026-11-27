"use client";

import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import {
  ConfirmationDialog,
  type ConfirmationLevel,
} from "@/components/common/ConfirmationDialog";

export interface ConfirmDeleteButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onConfirm: () => void | Promise<void>;
  recordName: string;
  recordId: string;
  module: string;
  level?: ConfirmationLevel;
  impactWarning?: string;
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  closeLabel?: string;
  loading?: boolean;
  children: ReactNode;
}

/**
 * Destructive button that funnels every click through the shared
 * ConfirmationDialog. Used by dense editor rows where a full-page dialog state
 * would duplicate logic in every caller.
 */
export function ConfirmDeleteButton({
  onConfirm,
  recordName,
  recordId,
  module,
  level = "warning",
  impactWarning,
  title,
  description,
  confirmLabel = "Confirm Delete",
  cancelLabel = "Cancel",
  closeLabel = "Close",
  loading = false,
  children,
  ...buttonProps
}: ConfirmDeleteButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        {...buttonProps}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        {children}
      </button>
      <ConfirmationDialog
        open={open}
        onOpenChange={setOpen}
        onConfirm={onConfirm}
        recordName={recordName}
        recordId={recordId}
        module={module}
        level={level}
        impactWarning={impactWarning}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        closeLabel={closeLabel}
        loading={loading}
      />
    </>
  );
}

export default ConfirmDeleteButton;
