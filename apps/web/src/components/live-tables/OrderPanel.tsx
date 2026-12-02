"use client";

import { useState } from "react";
import { ArrowRight, ArrowRightLeft, Pencil, Plus, Printer, Scissors, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { STORE_NAME } from "@/lib/live-tables/sample-data";
import type { LiveTable, OrderItem } from "@/lib/live-tables/types";
import {
  elapsedMs,
  formatClock,
  formatDuration,
  money,
  orderTotals,
} from "@/lib/live-tables/utils";

/** Standalone board: actions are wired to the console until the flows exist. */
const act = (action: string) => () => console.log(`[live-tables] ${action}`);

const QUICK_ITEMS: OrderItem[] = [
  { name: "Chicken biryani", qty: 1, amount: 42000, state: "served" },
  { name: "Village fried rice", qty: 1, amount: 22000, state: "served" },
  { name: "Palm sugar latte", qty: 1, amount: 18000, state: "in pass" },
  { name: "Iced sweet tea", qty: 1, amount: 5000, state: "served" },
];

export default function OrderPanel({
  table,
  now,
  onClose,
  onAddItem,
}: {
  table: LiveTable | null;
  now: number | null;
  onClose: () => void;
  onAddItem?: (tableId: string, item: OrderItem) => void;
}) {
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const order = table?.order ?? null;
  const totals = order ? orderTotals(order) : null;
  const elapsed = order && now ? elapsedMs(order.openedAt, now) : null;

  if (!table) {
    return (
      <aside className="hidden h-full flex-col items-center justify-center gap-2 lg:flex lg:border-l lg:border-live-border lg:pl-6">
        <p className="text-sm font-semibold text-live-text">No table selected</p>
        <p className="text-xs text-live-muted">Pick a table on the floor plan to see its bill.</p>
      </aside>
    );
  }

  return (
    <aside className="flex h-full min-h-0 flex-col max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:max-h-[70vh] max-lg:overflow-y-auto max-lg:rounded-t-2xl max-lg:border-t max-lg:border-live-border max-lg:bg-live-surface max-lg:p-5 max-lg:shadow-[0_-18px_45px_-25px_rgba(17,24,39,0.45)] lg:border-l lg:border-live-border lg:pl-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold text-live-muted">
            {STORE_NAME}
          </p>
          <h2 className="truncate text-2xl font-bold tracking-tight text-live-text">
            Table {table.name}
          </h2>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={act("edit table")}
            aria-label="Edit table"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-live-border text-live-muted transition-colors hover:bg-live-background hover:text-live-text"
          >
            <Pencil size={14} aria-hidden />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order panel"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-live-border text-live-muted transition-colors hover:bg-live-background hover:text-live-text"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2">
        {[
          { label: "Guests", value: table.guests ?? "–" },
          {
            label: "Opened",
            value: order ? (now ? formatClock(order.openedAt) : "–") : "–",
          },
          {
            label: "Elapsed",
            value: elapsed !== null ? formatDuration(elapsed) : "–",
          },
          { label: "Order", value: order?.number ?? "–" },
        ].map((meta) => (
          <div key={meta.label}>
            <p className="text-[9px] font-semibold text-live-muted">
              {meta.label}
            </p>
            <p className="truncate text-sm font-bold text-live-text">{meta.value}</p>
          </div>
        ))}
      </div>

      <div className="my-4 border-t border-dashed border-live-border" />

      {order && totals ? (
        <>
          <div className="grid grid-cols-[1fr_auto_auto] gap-3 pb-2 text-[9px] font-semibold text-live-muted">
            <span>Item</span>
            <span className="text-right">Qty</span>
            <span className="w-16 text-right">Amount</span>
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-live-border overflow-y-auto">
            {order.items.map((item) => (
              <li key={`${item.name}-${item.state}`} className="grid grid-cols-[1fr_auto_auto] gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-live-text">{item.name}</p>
                  {item.note ? (
                    <p className="truncate text-[10px] text-live-muted">{item.note}</p>
                  ) : null}
                  <p
                    className={cn(
                      "mt-0.5 flex items-center gap-1 text-[10px]",
                      item.state === "in pass" ? "text-live-primary" : "text-live-muted",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        item.state === "in pass" ? "bg-live-primary" : "bg-live-border",
                      )}
                    />
                    {item.state}
                  </p>
                </div>
                <span className="text-right text-xs text-live-muted">×{item.qty}</span>
                <span className="w-16 text-right text-xs font-semibold text-live-text">
                  {money(item.amount)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2">
            <button
              type="button"
              onClick={() => setShowQuickAdd((v) => !v)}
              className="flex items-center gap-1 self-start text-[11px] font-semibold text-live-primary hover:underline"
            >
              <Plus size={12} aria-hidden />
              Add item to this table
            </button>
            {showQuickAdd && onAddItem ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {QUICK_ITEMS.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => onAddItem(table.id, item)}
                    className="rounded-lg border border-live-border px-2 py-2 text-left text-[11px] font-medium text-live-text transition-colors hover:bg-live-background"
                  >
                    <span className="block truncate">{item.name}</span>
                    <span className="text-live-muted">Rp {money(item.amount)}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="mt-4 border-t border-dashed border-live-border pt-3">
            <div className="flex justify-between text-[11px] text-live-muted">
              <span>Subtotal · {totals.itemCount} items</span>
              <span className="font-semibold text-live-text">{money(totals.subtotal)}</span>
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-live-muted">
              <span>Member discount 10%</span>
              <span className="font-semibold text-live-primary">−{money(totals.discount)}</span>
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-live-muted">
              <span>Service 5%</span>
              <span className="font-semibold text-live-text">{money(totals.service)}</span>
            </div>
            <div className="mt-2 border-t border-live-border pt-2">
              <div className="flex items-end justify-between">
                <span className="text-[10px] font-semibold text-live-muted">
                  Total
                </span>
                <span className="text-2xl font-bold tracking-tight text-live-text">
                  Rp {money(totals.total)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="-rotate-3 rounded border border-red-300 px-2 py-0.5 text-[10px] font-bold text-red-600">
              Unpaid
            </span>
            <span className="text-[11px] text-live-muted">
              Bill not settled · {elapsed !== null ? formatDuration(elapsed) : "–"} open
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { label: "Move table", icon: ArrowRightLeft },
              { label: "Print bill", icon: Printer },
              { label: "Split bill", icon: Scissors },
            ].map(({ label, icon: Icon }) => (
              <button
                key={label}
                type="button"
                onClick={act(label.toLowerCase())}
                className="flex items-center justify-center gap-1 rounded-lg border border-live-border px-2 py-2 text-[11px] font-semibold text-live-text transition-colors hover:bg-live-background"
              >
                <Icon size={13} aria-hidden />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={act("charge")}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-live-primary px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#1D4ED8]"
          >
            Charge Rp {money(totals.total)}
            <ArrowRight size={16} aria-hidden />
          </button>
        </>
      ) : (
        <div className="flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2">
          <p className="text-sm font-semibold text-live-text">No open order</p>
          <p className="text-xs text-live-muted">
            {table.status === "reserved"
              ? `Reserved for ${table.guestName ?? "guest"} at ${table.reservedAt}`
              : "This table is free."}
          </p>
          <button
            type="button"
            onClick={act("start order")}
            className="mt-1 rounded-full bg-live-primary px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#1D4ED8]"
          >
            Start order
          </button>
        </div>
      )}
    </aside>
  );
}
