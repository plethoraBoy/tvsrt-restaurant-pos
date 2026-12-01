"use client";

import FloorTabs from "./FloorTabs";
import TableCard from "./TableCard";
import type { Floor } from "@/lib/live-tables/types";

const LEGEND = [
  { label: "Available", dot: "bg-live-border" },
  { label: "Occupied", dot: "bg-live-primary" },
  { label: "Reserved", dot: "bg-live-success" },
];

export default function FloorCanvas({
  floor,
  floors,
  selectedTableId,
  now,
  onSelectTable,
  onFloorChange,
}: {
  floor: Floor;
  floors: Floor[];
  selectedTableId: string | null;
  now: number | null;
  onSelectTable: (tableId: string) => void;
  onFloorChange: (floorId: string) => void;
}) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden
          className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-live-primary text-sm font-bold text-white"
        >
          S
        </span>
        <h1 className="text-xl font-bold tracking-tight text-live-text">Dine in</h1>
        <FloorTabs floors={floors} activeFloorId={floor.id} onChange={onFloorChange} />
        <div className="flex items-center gap-3 rounded-full border border-live-border px-3 py-1.5 max-sm:hidden">
          {LEGEND.map((item) => (
            <span key={item.label} className="flex items-center gap-1.5 text-[11px] text-live-muted">
              <span aria-hidden className={`h-2 w-2 rounded-full ${item.dot}`} />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-5 overflow-x-auto pb-1">
        <div className="relative h-[650px] w-[780px] rounded-2xl bg-live-canvas">
          {floor.zoneLabels.map((label) => (
            <span
              key={`${label.text}-${label.x}-${label.y}`}
              style={{ left: label.x, top: label.y }}
              className="absolute text-[11px] font-semibold uppercase tracking-[0.06em] text-live-muted"
            >
              {label.text}
            </span>
          ))}
          {floor.tables.map((table) => (
            <TableCard
              key={table.id}
              table={table}
              selected={table.id === selectedTableId}
              now={now}
              onSelect={() => onSelectTable(table.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
