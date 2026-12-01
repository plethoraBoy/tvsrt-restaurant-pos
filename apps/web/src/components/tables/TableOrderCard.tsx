"use client";

import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMoney } from "@/lib/format";
import type { OrderItemDetail } from "@/lib/tables/api";
import type { OrderSummary } from "@/lib/tables/types";

export default function TableOrderCard({
  order,
  items,
  selected,
  onToggleSelected,
  getQuantity,
  onQuantityChange,
}: {
  order: OrderSummary;
  items: OrderItemDetail[];
  selected: boolean;
  onToggleSelected: () => void;
  getQuantity: (itemId: string, original: number) => number;
  onQuantityChange: (itemId: string, delta: number, original: number) => void;
}) {
  const t = useTranslations();
  const money = useMoney();

  const lineTotal = (item: OrderItemDetail) => {
    const quantity = getQuantity(item.id, item.quantity);
    return (Number(item.total || 0) / Math.max(1, item.quantity)) * quantity;
  };
  return (
    <div className="rounded-[var(--radius-md)] border border-line bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <label className="flex min-w-0 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelected}
            aria-label={t("tables.live.selectOrder", { defaultValue: "Select {number}", number: order.orderNumber })}
            className="size-4 shrink-0 accent-[var(--primary)]"
          />
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold text-foreground">{order.orderNumber}</span>
            <span className="block text-[11px] text-muted">{t(`orders.statuses.${order.status}`)}</span>
          </span>
        </label>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">{money(Number(order.total || 0))}</span>
      </div>
      {items.length > 0 ? (
        <ul className="divide-y divide-line/60 px-3 py-1">
          {items.map((item) => {
            const quantity = getQuantity(item.id, item.quantity);
            return (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{item.menuItem?.name ?? "—"}</span>
                  {item.variantName ? <span className="block text-caption text-muted">{item.variantName}</span> : null}
                  <span className="mt-1 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onQuantityChange(item.id, -1, item.quantity)}
                      disabled={quantity <= 1}
                      aria-label={t("pos.stepper.decrease", { defaultValue: "Decrease quantity" })}
                      className="grid size-6 place-items-center rounded-full border border-line text-muted hover:text-foreground disabled:opacity-40"
                    >
                      <Minus size={12} aria-hidden />
                    </button>
                    <span className="min-w-5 text-center text-xs font-semibold tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => onQuantityChange(item.id, 1, item.quantity)}
                      aria-label={t("pos.stepper.increase", { defaultValue: "Increase quantity" })}
                      className="grid size-6 place-items-center rounded-full border border-line text-muted hover:text-foreground"
                    >
                      <Plus size={12} aria-hidden />
                    </button>
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-foreground">{money(lineTotal(item))}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-3 py-2 text-caption text-muted">{t("common.states.empty")}</p>
      )}
    </div>
  );
}
