"use client";

import { Badge } from "@restaurant-pos/ui";
import { statusTone } from "./forms";

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <Badge tone={statusTone(status)} variant="soft" size="sm">
      {label ?? status}
    </Badge>
  );
}
