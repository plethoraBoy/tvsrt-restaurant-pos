"use client";

import {
  buildCartLine,
  formatMinor,
  lineUnitMinor,
  localizedItemName,
  type PosCartLine,
  type PosMenuItemView,
} from "@restaurant-pos/pos-core";
import { CloseButton } from "@restaurant-pos/ui";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import PosStepper from "./PosStepper";

export interface CustomizationEditorProps {
  item: PosMenuItemView | null;
  locale: string;
  largeControls?: boolean;
  onClose: () => void;
  onAdd: (line: PosCartLine) => void;
}

function priceDeltaLabel(amountMinor: number, locale: string): string {
  const sign = amountMinor > 0 ? "+" : amountMinor < 0 ? "−" : "";
  return `${sign}${formatMinor(Math.abs(amountMinor), locale)}`;
}

export default function CustomizationEditor({
  item,
  locale,
  largeControls = false,
  onClose,
  onAdd,
}: CustomizationEditorProps) {
  const t = useTranslations();
  const baseId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [variantId, setVariantId] = useState<string | undefined>(
    () => item?.variants.find((variant) => variant.available)?.id,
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

  const preview = useMemo(
    () =>
      item
        ? buildCartLine(item, { variantId, addonIds, quantity, notes })
        : null,
    [item, variantId, addonIds, quantity, notes],
  );

  const groupState = useMemo(
    () =>
      (item?.addonGroups ?? []).map((group) => {
        const selectedCount = group.addons.filter((addon) => addonIds.includes(addon.id)).length;
        const minimum = group.required ? Math.max(1, group.minSelect) : group.minSelect;
        return { group, selectedCount, minimum };
      }),
    [item, addonIds],
  );

  const missingHintIds = groupState
    .filter(({ selectedCount, minimum }) => selectedCount < minimum)
    .map(({ group }) => `${baseId}-hint-${group.id}`)
    .join(" ");
  const hasMissingSelection = missingHintIds.length > 0;

  if (!item || !preview) return null;

  const toggleAddon = (addonId: string, maxSelect: number, groupAddonIds: string[]) => {
    setAddonIds((current) => {
      if (current.includes(addonId)) return current.filter((entry) => entry !== addonId);
      const selectedInGroup = current.filter((entry) => groupAddonIds.includes(entry)).length;
      if (maxSelect > 0 && selectedInGroup >= maxSelect) return current;
      return [...current, addonId];
    });
  };

  const optionClass = (selected: boolean, disabled: boolean) =>
    cn(
      "relative flex cursor-pointer flex-col items-start gap-1 rounded-[var(--radius-md)] border border-line bg-card p-3 pr-9 text-left font-semibold transition-colors peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-primary/30",
      largeControls ? "min-h-16 text-sm" : "min-h-14 text-xs",
      disabled && "cursor-not-allowed opacity-50",
      selected
        ? "border-primary bg-accent text-primary"
        : "text-foreground hover:border-primary/50",
    );

  return (
    <div
      className="modal-backdrop p-3 sm:p-5"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={localizedItemName(item, locale)}
        aria-describedby={hasMissingSelection ? missingHintIds : undefined}
        tabIndex={-1}
        className="modal max-h-[var(--layout-modal-max-height-xl)] max-w-3xl gap-0 overflow-hidden p-0 shadow-card outline-none"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line bg-card px-5 py-4">
          <div className="min-w-0">
            <div className="eyebrow text-primary">
              {t("pos.customize.title", { defaultValue: "Customize item" })}
            </div>
            <h2 className="section-title mt-1 text-lg">
              {localizedItemName(item, locale)}
            </h2>
            {item.description && <p className="mt-1 text-sm text-muted">{item.description}</p>}
          </div>
          <CloseButton
            size="lg"
            label={t("common.actions.close")}
            onClick={onClose}
            className="shrink-0"
          />
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-surface p-4 sm:p-5">
          {item.variants.length > 0 && (
            <fieldset className="m-0 border-0 p-0">
              <legend className="field-label text-sm text-foreground">{t("pos.variant")}</legend>
              <div
                role="radiogroup"
                aria-label={t("pos.variant")}
                className={cn("grid gap-2 sm:grid-cols-3", largeControls ? "grid-cols-1" : "grid-cols-2")}
              >
                {item.variants.map((variant) => {
                  const inputId = `${baseId}-variant-${variant.id}`;
                  const selected = variantId === variant.id;
                  return (
                    <label key={variant.id} htmlFor={inputId} className="relative block">
                      <input
                        id={inputId}
                        type="radio"
                        name={`${baseId}-variant`}
                        className="peer sr-only"
                        checked={selected}
                        disabled={!variant.available}
                        onChange={() => setVariantId(variant.id)}
                      />
                      <span className={optionClass(selected, !variant.available)}>
                        <span>{variant.name}</span>
                        {variant.priceDeltaMinor !== 0 && (
                          <small className="text-caption font-semibold text-muted tabular-nums">
                            {t("pos.customize.priceChange", {
                              amount: priceDeltaLabel(variant.priceDeltaMinor, locale),
                              defaultValue: "{amount}",
                            })}
                          </small>
                        )}
                        {selected && <Check size={16} className="absolute right-3 top-3" aria-hidden />}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {groupState.map(({ group, selectedCount, minimum }) => {
            const groupAddonIds = group.addons.map((addon) => addon.id);
            const atGroupLimit = group.maxSelect > 0 && selectedCount >= group.maxSelect;
            const hintId = `${baseId}-hint-${group.id}`;
            return (
              <fieldset className="m-0 border-0 p-0" key={group.id}>
                <legend className="field-label flex flex-wrap items-center gap-2 text-sm text-foreground">
                  <span>{group.name}</span>
                  {minimum > 0 && (
                    <span className="status-badge status-danger py-0 text-micro">
                      {t("pos.customize.required", { defaultValue: "Required" })}
                    </span>
                  )}
                  {group.maxSelect > 0 && (
                    <small className="text-caption font-medium text-muted">
                      {t("pos.customize.maxSelect", {
                        count: group.maxSelect,
                        defaultValue: "Max {count}",
                      })}
                    </small>
                  )}
                </legend>
                {selectedCount < minimum && (
                  <p id={hintId} className="mb-2 text-xs font-medium text-danger">
                    {t("pos.customize.minSelect", {
                      count: minimum,
                      defaultValue: "Choose at least {count}",
                    })}
                  </p>
                )}
                <div
                  className={cn(
                    "grid gap-2 sm:grid-cols-3",
                    largeControls ? "grid-cols-1" : "grid-cols-2",
                  )}
                >
                  {group.addons.map((addon) => {
                    const inputId = `${baseId}-addon-${addon.id}`;
                    const selected = addonIds.includes(addon.id);
                    const disabled = !addon.available || (atGroupLimit && !selected);
                    return (
                      <label key={addon.id} htmlFor={inputId} className="relative block">
                        <input
                          id={inputId}
                          type="checkbox"
                          className="peer sr-only"
                          checked={selected}
                          disabled={disabled}
                          onChange={() => toggleAddon(addon.id, group.maxSelect, groupAddonIds)}
                        />
                        <span className={optionClass(selected, disabled)}>
                          <span>{addon.name}</span>
                          <small className="text-caption font-semibold text-muted tabular-nums">
                            {t("pos.customize.priceChange", {
                              amount: priceDeltaLabel(addon.priceMinor, locale),
                              defaultValue: "{amount}",
                            })}
                          </small>
                          {selected && <Check size={16} className="absolute right-3 top-3" aria-hidden />}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          <div className="flex flex-wrap items-end gap-4">
            <div>
              <div className="field-label">{t("common.labels.quantity")}</div>
              <PosStepper
                value={quantity}
                onChange={setQuantity}
                largeControls={largeControls}
              />
            </div>
            <label className="min-w-48 flex-1">
              <span className="field-label">{t("pos.cart.itemNotes")}</span>
              <input
                className="control-input w-full min-w-0 w-full min-w-0"
                value={notes}
                maxLength={1000}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={t("pos.cart.specialInstructions")}
                aria-label={t("pos.cart.itemNotes")}
              />
            </label>
          </div>
        </div>

        <footer className="flex shrink-0 gap-2 border-t border-line bg-card px-4 py-3 sm:px-5">
          <button
            type="button"
            className={cn(
              "btn-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
              largeControls ? "h-12 px-5 text-sm" : "h-10 px-4 text-sm",
            )}
            onClick={onClose}
          >
            {t("common.actions.cancel")}
          </button>
          <button
            type="button"
            disabled={hasMissingSelection}
            aria-describedby={hasMissingSelection ? missingHintIds : undefined}
            className={cn(
              "btn-primary flex-1 justify-between px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
              largeControls && "h-14 text-base",
            )}
            onClick={() => {
              onAdd(preview);
              onClose();
            }}
          >
            <span>{t("pos.item.add")}</span>
            <span className="tabular-nums">
              {formatMinor(lineUnitMinor(preview) * preview.quantity, locale)}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}
