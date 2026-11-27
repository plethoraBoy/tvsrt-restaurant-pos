"use client";

import {
  formatMinor,
  lineTotalMinor,
  localizedItemName,
  minorToRupeeInput,
  parseRupeesToMinor,
  type PosCartLine as CartLine,
} from "@restaurant-pos/pos-core";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { memo, useState } from "react";
import { cn } from "@/lib/cn";
import PosQuantityStepper from "./PosQuantityStepper";

export interface PosCartLineProps {
  line: CartLine;
  locale: string;
  largeControls: boolean;
  onQuantity: (key: string, next: number) => void;
  onRemove: (key: string) => void;
  onDiscount: (key: string, discountMinor: number) => void;
}

/** One cart row; memoized so editing one line does not repaint the whole cart. */
const PosCartLine = memo(function PosCartLine({
  line,
  locale,
  largeControls,
  onQuantity,
  onRemove,
  onDiscount,
}: PosCartLineProps) {
  const t = useTranslations();
  const [discountDraft, setDiscountDraft] = useState<string | null>(null);
  const name = localizedItemName(line, locale);
  const grossMinor = lineTotalMinor(line);
  const discountMinor = line.discountMinor ?? 0;
  const discountValue = discountDraft ?? minorToRupeeInput(discountMinor);
  const discountTooLarge = parseRupeesToMinor(discountValue) > grossMinor;

  return (
    <article className="min-w-0 rounded-[var(--radius-md)] border border-line bg-card p-1.5 transition-colors hover:border-primary/40">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 title={name} className="truncate text-xs font-semibold">
            {name}
          </h3>
          {line.variantName && (
            <span className="mt-0.5 block truncate text-caption text-muted">{line.variantName}</span>
          )}
          {line.addonNames.length > 0 && (
            <span className="mt-0.5 block truncate text-caption text-muted">
              {line.addonNames.join(", ")}
            </span>
          )}
          {line.notes && (
            <span className="mt-0.5 block truncate text-caption italic text-muted">{line.notes}</span>
          )}
        </div>
        <button
          type="button"
          className="btn-ghost size-11 shrink-0 p-0 text-danger hover:bg-danger-bg hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          onClick={() => onRemove(line.key)}
          aria-label={t("pos.cart.removeLine", { name, defaultValue: "Remove {name}" })}
        >
          <Trash2 size={16} aria-hidden />
        </button>
      </div>
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center justify-between gap-2">
        <PosQuantityStepper
          value={line.quantity}
          min={1}
          largeControls={largeControls}
          label={t("common.labels.quantity", { defaultValue: "Quantity" })}
          decreaseLabel={t("pos.stepper.decrease", { defaultValue: "Decrease quantity" })}
          increaseLabel={t("pos.stepper.increase", { defaultValue: "Increase quantity" })}
          onChange={(next) => onQuantity(line.key, next - line.quantity)}
        />
        <strong className="text-xs font-semibold tabular-nums" aria-live="polite">
          {formatMinor(grossMinor - discountMinor, locale)}
        </strong>
      </div>
      <label className="mt-1.5 flex min-w-0 items-center gap-2 rounded-[var(--radius-sm)] bg-surface px-2">
        <span className="shrink-0 text-caption font-semibold text-muted">
          {t("pos.cart.lineDiscount", { defaultValue: "Discount" })}
        </span>
        <input
          type="number"
          min="0"
          max={minorToRupeeInput(grossMinor)}
          step="0.01"
          inputMode="decimal"
          value={discountValue}
          onChange={(event) => {
            const value = event.target.value;
            setDiscountDraft(value);
            const minor = parseRupeesToMinor(value);
            if (minor <= grossMinor) onDiscount(line.key, minor);
          }}
          onBlur={() => setDiscountDraft(null)}
          aria-invalid={discountTooLarge}
          aria-label={t("pos.cart.lineDiscountFor", {
            name,
            defaultValue: "Discount for {name}",
          })}
          className={cn(
            "h-11 min-w-0 flex-1 bg-transparent text-right text-xs font-semibold tabular-nums text-foreground outline-none",
            discountTooLarge && "text-danger",
          )}
        />
      </label>
      {discountTooLarge && (
        <p className="mt-1 text-caption font-medium text-danger" role="alert">
          {t("pos.cart.discountTooLarge", {
            max: minorToRupeeInput(grossMinor),
            defaultValue: "Discount cannot exceed {max}",
          })}
        </p>
      )}
    </article>
  );
});

export default PosCartLine;
