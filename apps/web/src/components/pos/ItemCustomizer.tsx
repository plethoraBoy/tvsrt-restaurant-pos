"use client";

import {
  buildCartLine,
  formatMinor,
  lineUnitMinor,
  localizedItemName,
  type PosCartLine,
  type PosMenuItemView,
} from "@restaurant-pos/pos-core";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Stepper } from "./ui";

interface ItemCustomizerProps {
  item: PosMenuItemView | null;
  locale: string;
  onClose: () => void;
  onAdd: (line: PosCartLine) => void;
}

const labelClass = "field-label";

export default function ItemCustomizer({ item, locale, onClose, onAdd }: ItemCustomizerProps) {
  const t = useTranslations();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [variantId, setVariantId] = useState<string | undefined>(
    () => item?.variants[0]?.id,
  );
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!item) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener("keydown", handleKey);
  }, [item, onClose]);

  const preview = useMemo(() => {
    if (!item) return null;
    return buildCartLine(item, { variantId, addonIds, quantity, notes });
  }, [item, variantId, addonIds, quantity, notes]);

  if (!item || !preview) return null;

  const toggleAddon = (id: string, maxSelect: number) => {
    setAddonIds((current) => {
      if (current.includes(id)) return current.filter((entry) => entry !== id);
      if (maxSelect > 0 && current.length >= maxSelect) return current;
      return [...current, id];
    });
  };

  return (
    <div
      className="modal-backdrop p-3 sm:p-5"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        className="modal max-h-[var(--layout-modal-max-height-lg)] max-w-2xl gap-0 overflow-hidden p-0 shadow-card outline-none"
        role="dialog"
        aria-modal="true"
        aria-label={localizedItemName(item, locale)}
        tabIndex={-1}
        ref={dialogRef}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line bg-card px-5 py-4">
          <div className="min-w-0">
            <div className="eyebrow text-primary">{t("pos.item.add")}</div>
            <h2 className="section-title mt-1 text-lg">
              {localizedItemName(item, locale)}
            </h2>
            {item.description && <p className="mt-1 text-sm text-muted">{item.description}</p>}
          </div>
          <button
            type="button"
            className="btn-ghost size-9 shrink-0 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            onClick={onClose}
            aria-label={t("common.actions.close")}
          >
            <X size={18} aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-surface p-4 sm:p-5">
          {item.variants.length > 0 && (
            <fieldset className="m-0 border-0 p-0">
              <legend className="field-label text-sm text-foreground">{t("pos.variant")}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {item.variants.map((variant) => {
                  const selected = variantId === variant.id;
                  return (
                    <button
                      type="button"
                      key={variant.id}
                      disabled={!variant.available}
                      aria-pressed={selected}
                      className={cn(
                        "relative flex min-h-14 flex-col items-start gap-1 rounded-[var(--radius-md)] border border-line bg-card p-3 pr-8 text-left font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                        selected
                          ? "border-primary bg-accent text-primary"
                          : "text-foreground hover:border-primary/50",
                      )}
                      onClick={() => setVariantId(variant.id)}
                    >
                      <span className="text-xs">{variant.name}</span>
                      {variant.priceDeltaMinor !== 0 && (
                        <small className="text-caption font-semibold text-muted tabular-nums">
                          {variant.priceDeltaMinor > 0 ? "+" : ""}
                          {formatMinor(variant.priceDeltaMinor, locale)}
                        </small>
                      )}
                      {selected && <Check size={16} className="absolute right-2.5 top-2.5" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {item.addonGroups.map((group) => (
            <fieldset className="m-0 border-0 p-0" key={group.id}>
              <legend className="field-label flex flex-wrap items-center gap-1 text-sm text-foreground">
                <span>{group.name}</span>
                {group.required && <span className="text-danger"> *</span>}
                {group.maxSelect > 0 && (
                  <small className="text-caption font-medium text-muted">
                    {" · "}
                    {t("pos.customize.maxSelect", { count: group.maxSelect })}
                  </small>
                )}
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {group.addons.map((addon) => {
                  const selected = addonIds.includes(addon.id);
                  return (
                    <button
                      type="button"
                      key={addon.id}
                      disabled={!addon.available}
                      className={cn(
                        "relative flex min-h-14 flex-col items-start gap-1 rounded-[var(--radius-md)] border border-line bg-card p-3 pr-8 text-left font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                        selected
                          ? "border-primary bg-accent text-primary"
                          : "text-foreground hover:border-primary/50",
                      )}
                      aria-pressed={selected}
                      onClick={() => toggleAddon(addon.id, group.maxSelect)}
                    >
                      <span className="text-xs">{addon.name}</span>
                      {addon.priceMinor !== 0 && (
                        <small className="text-caption font-semibold text-muted tabular-nums">
                          +{formatMinor(addon.priceMinor, locale)}
                        </small>
                      )}
                      {selected && <Check size={16} className="absolute right-2.5 top-2.5" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}

          <div className="flex flex-wrap items-end gap-4">
            <div>
              <div className={labelClass}>{t("common.labels.quantity")}</div>
              <Stepper value={quantity} onChange={setQuantity} />
            </div>
            <label className="min-w-48 flex-1">
              <span className={labelClass}>{t("pos.cart.itemNotes")}</span>
              <input
                className="control-input w-full min-w-0 w-full min-w-0"
                value={notes}
                maxLength={1000}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={t("pos.cart.specialInstructions")}
              />
            </label>
          </div>
        </div>

        <footer className="flex shrink-0 gap-2 border-t border-line bg-card px-4 py-3 sm:px-5">
          <button
            type="button"
            className="btn-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            onClick={onClose}
          >
            {t("common.actions.cancel")}
          </button>
          <button
            type="button"
            className="btn-primary h-12 flex-1 justify-between px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            onClick={() => {
              onAdd(preview);
              onClose();
            }}
          >
            <span>{t("pos.item.add")}</span>
            <span className="tabular-nums">{formatMinor(lineUnitMinor(preview) * preview.quantity, locale)}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
