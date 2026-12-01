"use client";

import { floorStats } from "@/lib/live-tables/utils";

export default function SeatsBar({ stats }: { stats: ReturnType<typeof floorStats> }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-live-surface px-4 py-3 shadow-[0_6px_16px_-14px_rgba(17,24,39,0.45)]">
      <span className="text-xs font-semibold text-live-text">Seats</span>
      <span className="flex items-center gap-1.5 text-xs text-live-muted">
        <span aria-hidden className="h-2 w-2 rounded-full bg-live-border" />
        Free {stats.free}
      </span>
      <span className="flex items-center gap-1.5 text-xs text-live-success">
        <span aria-hidden className="h-2 w-2 rounded-full bg-live-success" />
        Reserved {stats.reserved}
      </span>
      <span className="flex items-center gap-1.5 text-xs text-live-primary">
        <span aria-hidden className="h-2 w-2 rounded-full bg-live-primary" />
        Seated {stats.seated}
      </span>

      <div className="ml-auto flex min-w-[180px] flex-1 items-center gap-2 sm:flex-none">
        <span className="text-xs text-live-muted">Occupancy</span>
        <span className="h-1.5 w-24 overflow-hidden rounded-full bg-live-border">
          <span
            className="block h-full rounded-full bg-live-primary"
            style={{ width: `${stats.occupancy}%` }}
          />
        </span>
        <span className="text-xs font-bold text-live-text">{stats.occupancy}%</span>
      </div>
    </div>
  );
}
