"use client";

import { cn } from "@/lib/cn";
import type { Floor } from "@/lib/live-tables/types";

export default function FloorTabs({
  floors,
  activeFloorId,
  onChange,
}: {
  floors: Floor[];
  activeFloorId: string;
  onChange: (floorId: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Floor"
      className="flex items-center gap-1 rounded-full bg-live-background p-1"
    >
      {floors.map((floor) => {
        const active = floor.id === activeFloorId;
        return (
          <button
            key={floor.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(floor.id)}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
              active
                ? "bg-live-primary text-white shadow-sm"
                : "text-live-muted hover:text-live-text",
            )}
          >
            {floor.name}
          </button>
        );
      })}
    </div>
  );
}
