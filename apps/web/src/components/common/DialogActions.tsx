import { Button } from "@restaurant-pos/ui";
import { cn } from "@/lib/cn";

export const dialogActionsClass = "flex flex-col gap-2 sm:flex-row sm:justify-end";

interface DialogActionsProps {
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  disabled?: boolean;
  confirmTone?: "primary" | "danger";
  className?: string;
}

export function DialogActions({
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  disabled = false,
  confirmTone = "primary",
  className,
}: DialogActionsProps) {
  return (
    <div className={cn(dialogActionsClass, className)}>
      <Button type="button" variant="outline" onClick={onCancel} className="w-full sm:w-auto sm:min-w-32">
        {cancelLabel}
      </Button>
      <Button
        type="button"
        variant={confirmTone === "danger" ? "danger" : "primary"}
        onClick={onConfirm}
        disabled={disabled}
        className="w-full sm:w-auto sm:min-w-32"
      >
        {confirmLabel}
      </Button>
    </div>
  );
}
