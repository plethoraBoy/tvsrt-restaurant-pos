"use client";

import { useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { isGridCoords, type Direction, type GridPoint } from "@/lib/tables/layout";
import type { DiningTable } from "@/lib/tables/types";
import type { FloorTone } from "@/lib/tables/live";

const CELL = 120;
const TABLE_WIDTH = 124;
const TABLE_HEIGHT = 100;
const MIN_COLUMNS = 6;
const MIN_ROWS = 4;

const toneStyles: Record<FloorTone, { body: string; dot: string }> = {
  available: { body: "border-success/30 bg-success-bg text-success", dot: "bg-success" },
  occupied: { body: "border-warning/40 bg-warning-bg text-warning", dot: "bg-warning" },
  reserved: { body: "border-info/40 bg-info-bg text-info", dot: "bg-info" },
  cleaning: { body: "border-line bg-secondary text-muted", dot: "bg-muted" },
  ready: { body: "border-success/50 bg-success-bg text-success", dot: "bg-success" },
  paid: { body: "border-primary/35 bg-primary-light text-primary", dot: "bg-primary" },
};

const shapeClass: Record<string, string> = {
  round: "rounded-full",
  rectangle: "rounded-[var(--radius-xl)]",
  "rectangle-vertical": "rounded-[var(--radius-xl)]",
  square: "rounded-[var(--radius-lg)]",
};

function tableDimensions(shape: string, capacity: number): { width: number; height: number } {
  const cap = Math.max(1, capacity);
  let width = TABLE_WIDTH;
  let height = TABLE_HEIGHT;
  if (cap <= 2) {
    width = 88;
    height = 72;
  } else if (cap <= 4) {
    width = 124;
    height = 100;
  } else if (cap <= 6) {
    width = 150;
    height = 112;
  } else {
    width = 172;
    height = 124;
  }
  if (shape === "rectangle-vertical") return { width: height, height: width };
  return { width, height };
}

const DIRECTIONS: Direction[] = ["up", "left", "right", "down"];
const NUDGE_ICON: Record<Direction, string> = { up: "↑", left: "←", right: "→", down: "↓" };

export interface FloorPlanCanvasProps {
  tables: readonly DiningTable[];
  selectedIds: readonly string[];
  mergedIds?: ReadonlySet<string>;
  mergeMode?: boolean;
  busy?: boolean;
  toneFor: (table: DiningTable) => FloorTone;
  statusFor: (table: DiningTable) => string;
  totalFor?: (table: DiningTable) => string | null;
  onActivate: (tableId: string, additive: boolean) => void;
  onToggleSelect: (tableId: string, additive: boolean) => void;
  onMove: (tableId: string, point: GridPoint) => void;
  /** Editor-only move handles; keeps arrow-key and button movement available. */
  onNudge?: (table: DiningTable, direction: Direction) => void;
  label: string;
  emptyLabel: string;
  children?: ReactNode;
}

interface FloorTableTileProps {
  table: DiningTable;
  gridMode: boolean;
  tone: FloorTone;
  status: string;
  total: string | null;
  selected: boolean;
  merged: boolean;
  mergeMode: boolean;
  busy: boolean;
  x: number;
  y: number;
  onActivate: (additive: boolean) => void;
  onToggleSelect: (additive: boolean) => void;
  onMove: (point: GridPoint) => void;
  onNudge?: (direction: Direction) => void;
}

/** One table with its chairs, matching the floor-management reference. */
function FloorTableTile({
  table,
  gridMode,
  tone,
  status,
  total,
  selected,
  merged,
  mergeMode,
  busy,
  x,
  y,
  onActivate,
  onToggleSelect,
  onMove,
  onNudge,
}: FloorTableTileProps) {
  const t = useTranslations();
  const drag = useRef<{ x: number; y: number; originX: number; originY: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const nodeRef = useRef<HTMLButtonElement>(null);
  const frameRef = useRef<number | null>(null);
  const pending = useRef({ dx: 0, dy: 0 });

  const dims = tableDimensions(table.shape, table.capacity);
  const style: CSSProperties = { left: x, top: y, width: dims.width, height: dims.height };

  const clearDrag = () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    if (nodeRef.current) nodeRef.current.style.transform = "";
    drag.current = null;
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (mergeMode || busy || event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or cancelled pointers still get the same local drag behaviour.
    }
    drag.current = { x: event.clientX, y: event.clientY, originX: x, originY: y, moved: false };
    pending.current = { dx: 0, dy: 0 };
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const state = drag.current;
    if (!state) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) state.moved = true;
    pending.current = { dx, dy };
    // Paint the drag directly on the node; no React render per pointer move.
    if (frameRef.current === null) {
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        if (nodeRef.current) {
          const { dx: px, dy: py } = pending.current;
          nodeRef.current.style.transform = `translate3d(${px}px, ${py}px, 0)`;
        }
      });
    }
  };

  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    const state = drag.current;
    if (!state || !state.moved) {
      clearDrag();
      return;
    }
    suppressClick.current = true;
    clearDrag();
    const nextX = state.originX + event.clientX - state.x;
    const nextY = state.originY + event.clientY - state.y;
    if (gridMode) {
      onMove({
        posX: Math.max(0, Math.min(11, Math.round(nextX / CELL))),
        posY: Math.max(0, Math.min(11, Math.round(nextY / CELL))),
      });
      return;
    }
    const snap = (value: number) => Math.max(0, Math.round(value / 10) * 10);
    onMove({ posX: snap(nextX), posY: snap(nextY) });
  };

  const activate = (additive: boolean) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (mergeMode) onToggleSelect(additive);
    else onActivate(additive);
  };

  return (
    <div
      role="gridcell"
      aria-selected={selected}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activate(event.shiftKey);
          return;
        }
        const direction = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[
          event.key
        ] as Direction | undefined;
        if (direction && onNudge) {
          event.preventDefault();
          onNudge(direction);
        }
      }}
      className="group absolute touch-none"
      style={style}
    >
      <button
        ref={nodeRef}
        type="button"
        disabled={busy && !mergeMode}
        onClick={(event) => activate(event.shiftKey || event.ctrlKey || event.metaKey)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={clearDrag}
        aria-pressed={mergeMode ? selected : undefined}
        aria-label={`${table.number}, ${status}, ${t("tables.capacity", { count: table.capacity })}`}
        className={cn(
          "absolute inset-0 flex cursor-grab flex-col items-center justify-center gap-0.5 border px-2 text-center shadow-sm outline-none transition-colors active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          shapeClass[table.shape] ?? shapeClass.square,
          toneStyles[tone].body,
          selected && "ring-2 ring-primary ring-offset-2",
          merged && "border-dashed",
        )}
      >
        {(() => {
          const capacity = Math.max(1, table.capacity);
          const topCount = Math.min(4, Math.ceil(capacity / 2));
          const bottomCount = Math.min(4, capacity - topCount);
          return (
            <>
              <span aria-hidden className="pointer-events-none absolute -top-2 inset-x-3 flex justify-around">
                {Array.from({ length: topCount }, (_, index) => (
                  <span key={`top-${index}`} className={cn("h-2 rounded-full bg-current opacity-20", topCount >= 4 ? "w-5" : "w-7")} />
                ))}
              </span>
              <span aria-hidden className="pointer-events-none absolute -bottom-2 inset-x-3 flex justify-around">
                {Array.from({ length: bottomCount }, (_, index) => (
                  <span key={`bottom-${index}`} className={cn("h-2 rounded-full bg-current opacity-20", bottomCount >= 4 ? "w-5" : "w-7")} />
                ))}
              </span>
            </>
          );
        })()}
        <span className="text-lg font-semibold leading-none tabular-nums">{table.number}</span>
        <span className="text-[10px] leading-tight opacity-80">
          {t("tables.seats", { count: table.capacity })}
        </span>
        <span className="max-w-full truncate text-[10px] font-medium leading-tight">{status}</span>
        {total ? <span className="text-[10px] tabular-nums leading-tight opacity-80">{total}</span> : null}
        {mergeMode && selected ? (
          <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-primary text-primary-contrast">
            <Check size={12} aria-hidden />
          </span>
        ) : null}
      </button>

      {onNudge && !mergeMode ? (
        <div className="absolute inset-x-1 bottom-1 z-10 grid grid-cols-4 gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          {DIRECTIONS.map((direction) => (
            <button
              key={direction}
              type="button"
              data-testid={`table-move-${direction}-${table.id}`}
              disabled={busy}
              aria-label={`${t("tables.table", { number: table.number })} — ${direction}`}
              onClick={() => onNudge(direction)}
              className="grid h-6 place-items-center rounded-[var(--radius-sm)] border border-line bg-card/95 text-[11px] font-semibold text-muted outline-none transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
            >
              {NUDGE_ICON[direction]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Shared spatial floor plan. Table positions may be legacy grid cells (0-11) or
 * pixels; `isGridCoords` keeps one floor in a single coordinate system.
 */
export default function FloorPlanCanvas({
  tables,
  selectedIds,
  mergedIds,
  mergeMode = false,
  busy = false,
  toneFor,
  statusFor,
  totalFor,
  onActivate,
  onToggleSelect,
  onMove,
  onNudge,
  label,
  emptyLabel,
  children,
}: FloorPlanCanvasProps) {
  const [overrides, setOverrides] = useState<Record<string, GridPoint>>({});
  const gridMode = useMemo(() => tables.length > 0 && tables.every(isGridCoords), [tables]);
  const renderedTables = useMemo(
    () => tables.map((table) => (overrides[table.id] ? { ...table, ...overrides[table.id] } : table)),
    [tables, overrides],
  );
  const toPx = (value: number) => (gridMode ? value * CELL : value);
  const size = useMemo(() => {
    const px = (value: number) => (gridMode ? value * CELL : value);
    return {
      width: Math.max(
        MIN_COLUMNS * CELL,
        ...renderedTables.map((table) => px(table.posX) + tableDimensions(table.shape, table.capacity).width + CELL / 2),
      ),
      height: Math.max(
        MIN_ROWS * CELL,
        ...renderedTables.map((table) => px(table.posY) + tableDimensions(table.shape, table.capacity).height + CELL / 2),
      ),
    };
  }, [renderedTables, gridMode]);

  if (tables.length === 0) {
    return (
      <div className="grid min-h-64 place-items-center rounded-[var(--radius-lg)] border border-dashed border-line bg-surface/40 p-6 text-center text-sm text-muted">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="relative overflow-auto rounded-[var(--radius-lg)] border border-line bg-surface/30">
      <div
        role="grid"
        aria-label={label}
        className="relative min-w-full p-4"
        style={{
          width: size.width,
          height: size.height,
          backgroundImage:
            "radial-gradient(circle, var(--border) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      >
        {renderedTables.map((table) => (
          <FloorTableTile
            key={table.id}
            table={table}
            gridMode={gridMode}
            tone={toneFor(table)}
            status={statusFor(table)}
            total={totalFor?.(table) ?? null}
            selected={selectedIds.includes(table.id)}
            merged={mergedIds?.has(table.id) ?? false}
            mergeMode={mergeMode}
            busy={busy}
            x={toPx(table.posX)}
            y={toPx(table.posY)}
            onActivate={(additive) => onActivate(table.id, additive)}
            onToggleSelect={(additive) => onToggleSelect(table.id, additive)}
            onMove={(point) => {
              setOverrides((current) => ({ ...current, [table.id]: point }));
              onMove(table.id, point);
            }}
            onNudge={onNudge ? (direction) => onNudge(table, direction) : undefined}
          />
        ))}
        {children}
      </div>
    </div>
  );
}
