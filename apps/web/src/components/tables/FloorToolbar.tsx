"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { FloorToneCounts } from "@/lib/tables/live";
import type { Floor } from "@/lib/tables/types";

export function FloorTabs({
  floors,
  value,
  onChange,
}: {
  floors: readonly Floor[];
  value?: string;
  onChange: (floorId: string) => void;
}) {
  const t = useTranslations();
  if (floors.length === 0) return null;
  return (
    <div
      role="tablist"
      aria-label={t("tables.editor.floor")}
      className="flex min-w-0 items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {floors.map((floor) => {
        const active = floor.id === value;
        return (
          <button
            key={floor.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(floor.id)}
            className={cn(
              "h-9 shrink-0 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              active
                ? "bg-primary text-primary-contrast shadow-sm"
                : "border border-line bg-card text-muted hover:border-primary/40 hover:text-foreground",
            )}
          >
            {floor.name}
          </button>
        );
      })}
    </div>
  );
}

const LEGEND: Array<{ key: keyof FloorToneCounts; dot: string }> = [
  { key: "available", dot: "bg-success" },
  { key: "occupied", dot: "bg-warning" },
  { key: "reserved", dot: "bg-info" },
  { key: "cleaning", dot: "bg-muted" },
];

export function FloorLegend({ counts }: { counts: FloorToneCounts }) {
  const t = useTranslations();
  return (
    <div
      aria-label={t("tables.live.legend", { defaultValue: "Table status" })}
      className="flex min-w-0 flex-wrap items-center gap-1.5"
    >
      {LEGEND.map(({ key, dot }) => (
        <span
          key={key}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 text-xs font-medium text-muted"
        >
          <span aria-hidden className={cn("size-2 rounded-full", dot)} />
          {t(`tables.status.${key.toUpperCase()}`)}
          <strong className="tabular-nums text-foreground">{counts[key]}</strong>
        </span>
      ))}
    </div>
  );
}

export function FloorStats({
  tables,
  seats,
  className,
}: {
  tables: number;
  seats: number;
  className?: string;
}) {
  const t = useTranslations();
  return (
    <p className={cn("text-sm text-muted tabular-nums", className)}>
      {t("tables.live.stats", { tables, seats })}
    </p>
  );
}
