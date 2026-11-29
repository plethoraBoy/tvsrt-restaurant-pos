import type { ReactNode } from "react";

export type TableFigureTone = "free" | "reserved" | "running" | "ready" | "done" | "cleaning";

const surface: Record<TableFigureTone, string> = {
  free: "bg-card",
  reserved: "bg-muted",
  running: "bg-card",
  ready: "bg-card",
  done: "bg-card",
  cleaning: "bg-muted",
};

const numberPlate: Record<TableFigureTone, string> = {
  free: "bg-danger text-background",
  reserved: "bg-card text-foreground ring-1 ring-line",
  running: "bg-card text-danger ring-1 ring-danger/30",
  ready: "bg-warning text-background",
  done: "bg-success text-background",
  cleaning: "bg-card text-muted ring-1 ring-line",
};

export interface TableFigureProps {
  number: string;
  tone: TableFigureTone;
  selected?: boolean;
  chip?: ReactNode;
}

/** A table and its four seats. Used by the live view and the floor editor. */
export default function TableFigure({ number, tone, selected = false, chip }: TableFigureProps) {
  return (
    <div className="relative mx-auto h-20 w-28 shrink-0 pb-3">
      <span className="absolute left-1 top-0 h-2.5 w-8 rounded-b-[var(--radius-md)] bg-muted" aria-hidden />
      <span className="absolute right-1 top-0 h-2.5 w-8 rounded-b-[var(--radius-md)] bg-muted" aria-hidden />
      <span className="absolute bottom-3 left-1 h-2.5 w-8 rounded-t-[var(--radius-md)] bg-muted" aria-hidden />
      <span className="absolute bottom-3 right-1 h-2.5 w-8 rounded-t-[var(--radius-md)] bg-muted" aria-hidden />
      <div
        className={`absolute inset-x-1.5 bottom-3 top-2.5 rounded-[var(--radius-lg)] border border-line shadow-sm ${surface[tone]} ${selected ? "ring-2 ring-primary" : ""}`}
      >
        <span
          className={`absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-xs font-bold tabular-nums ${numberPlate[tone]}`}
        >
          {number}
        </span>
      </div>
      {chip ? <span className="absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap">{chip}</span> : null}
    </div>
  );
}
