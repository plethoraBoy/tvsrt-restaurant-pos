"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { LiveTable, TableStatus } from "@/lib/live-tables/types";
import {
  elapsedMs,
  formatHHMM,
  money,
  orderTotals,
  seatCount,
} from "@/lib/live-tables/utils";

const TONE: Record<TableStatus, { bar: string; text: string; chair: string }> = {
  free: { bar: "bg-live-border", text: "text-live-muted", chair: "bg-live-border" },
  reserved: { bar: "bg-live-success", text: "text-live-success", chair: "bg-live-success" },
  seated: { bar: "bg-live-primary", text: "text-live-primary", chair: "bg-live-primary" },
};

type Edge = "top" | "bottom" | "left" | "right";

function chairStyle(edge: Edge, index: number, count: number): CSSProperties {
  const position = `${((index + 1) / (count + 1)) * 100}%`;
  if (edge === "top") return { left: position, top: -6, transform: "translateX(-50%)" };
  if (edge === "bottom") return { left: position, bottom: -6, transform: "translateX(-50%)" };
  if (edge === "left") return { top: position, left: -6, transform: "translateY(-50%)" };
  return { top: position, right: -6, transform: "translateY(-50%)" };
}

export default function TableCard({
  table,
  selected,
  now,
  onSelect,
}: {
  table: LiveTable;
  selected: boolean;
  now: number | null;
  onSelect: () => void;
}) {
  const tone = TONE[table.status];
  const chairs: ReactNode[] = [];

  if (table.kind !== "bar") {
    (Object.keys(table.seats) as Edge[]).forEach((edge) => {
      const count = table.seats[edge];
      for (let index = 0; index < count; index += 1) {
        chairs.push(
          <span
            key={`${edge}-${index}`}
            aria-hidden
            style={chairStyle(edge, index, count)}
            className={cn(
              "absolute rounded-full",
              edge === "top" || edge === "bottom" ? "h-[10px] w-6" : "h-6 w-[10px]",
              selected ? "bg-live-primary" : tone.chair,
            )}
          />,
        );
      }
    });
  }

  const statusLine =
    table.status === "seated" && table.order
      ? `Seated ${now ? formatHHMM(elapsedMs(table.order.openedAt, now)) : "--:--"}`
      : table.status === "reserved"
        ? `Reserved ${table.reservedAt}`
        : "Free";

  const detailLine = table.order
    ? money(orderTotals(table.order).total)
    : table.guestName && table.guests
      ? `${table.guestName} · ${table.guests} pax`
      : table.guests
        ? `${table.guests} pax`
        : `${seatCount(table)} seats`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${table.name}, ${statusLine}`}
      style={{ left: table.x, top: table.y, width: table.w, height: table.h }}
      className={cn(
        "absolute flex flex-col justify-center gap-0.5 rounded-[10px] bg-live-surface px-3 py-2 text-left shadow-[0_6px_16px_-10px_rgba(17,24,39,0.45)] outline-none transition-shadow hover:shadow-[0_10px_22px_-12px_rgba(17,24,39,0.5)] focus-visible:ring-2 focus-visible:ring-live-primary",
        selected && "shadow-[0_10px_22px_-12px_rgba(37,99,235,0.65)] ring-2 ring-live-primary",
      )}
    >
      {chairs}
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-2 left-0 w-[3px] rounded-full",
          selected ? "bg-live-primary" : tone.bar,
        )}
      />
      <span className="truncate text-[12px] font-semibold leading-tight text-live-text">
        {table.name}
      </span>
      <span className={cn("truncate text-[10px] font-semibold leading-tight", tone.text)}>
        {statusLine}
      </span>
      {table.kind === "bar" ? (
        <>
          <span className="truncate text-[10px] leading-tight text-live-muted">{table.note}</span>
          <span className="mt-1 flex gap-1" aria-hidden>
            {Array.from({ length: 5 }, (_, index) => (
              <span
                key={index}
                className={cn(
                  "h-3 w-3 rounded-full",
                  index < (table.stoolsSeated ?? 0) ? "bg-live-primary" : "bg-live-border",
                )}
              />
            ))}
          </span>
        </>
      ) : (
        <span className="truncate text-[10px] leading-tight text-live-muted">{detailLine}</span>
      )}
    </button>
  );
}
