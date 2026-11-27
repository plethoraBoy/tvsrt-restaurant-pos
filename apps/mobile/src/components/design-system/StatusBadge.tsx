import { Badge, type BadgeTone } from "./Badge";

export type StatusKey =
  | "online"
  | "offline"
  | "checking"
  | "pending"
  | "syncing"
  | "synced"
  | "conflict"
  | "ready"
  | "paused";

interface StatusStyle {
  tone: BadgeTone;
  label: string;
  compactLabel: string;
}

/** One vocabulary for connection, sync and workflow state across POS screens. */
export const STATUS_STYLES: Record<StatusKey, StatusStyle> = {
  online: { tone: "success", label: "Online", compactLabel: "On" },
  offline: { tone: "danger", label: "Offline", compactLabel: "Off" },
  checking: { tone: "neutral", label: "Checking…", compactLabel: "…" },
  pending: { tone: "warning", label: "Pending", compactLabel: "Pending" },
  syncing: { tone: "info", label: "Syncing", compactLabel: "Sync" },
  synced: { tone: "success", label: "Synced", compactLabel: "Done" },
  conflict: { tone: "danger", label: "Conflict", compactLabel: "Conflict" },
  ready: { tone: "success", label: "Ready", compactLabel: "Ready" },
  paused: { tone: "neutral", label: "Paused", compactLabel: "Paused" },
};

export interface StatusBadgeProps {
  status: StatusKey;
  /** Override the default status copy, e.g. `${count} pending`. */
  label?: string;
  compact?: boolean;
  accessibilityLabel?: string;
}

/** Semantic status pill; colour is always paired with text or a dot. */
export function StatusBadge({ status, label, compact = false, accessibilityLabel }: StatusBadgeProps) {
  const style = STATUS_STYLES[status];
  const text = label ?? (compact ? style.compactLabel : style.label);
  return (
    <Badge
      label={text}
      tone={style.tone}
      dot
      accessibilityLabel={accessibilityLabel ?? `Status: ${style.label}`}
    />
  );
}
