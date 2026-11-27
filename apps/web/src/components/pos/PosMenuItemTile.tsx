"use client";

import { formatMinor, type PosMenuItemView } from "@restaurant-pos/pos-core";
import { Plus } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { memo } from "react";
import { cn } from "@/lib/cn";

export interface PosMenuItemTileProps {
  item: PosMenuItemView;
  name: string;
  locale: string;
  count: number;
  largeControls: boolean;
  onActivate: (item: PosMenuItemView) => void;
}

const TILE_IMAGE_SIZES = "(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 25vw";

/**
 * A single menu tile. Memoized because large menus re-render on every cart
 * change; only the selected tile's `count` prop usually differs.
 */
const PosMenuItemTile = memo(function PosMenuItemTile({
  item,
  name,
  locale,
  count,
  largeControls,
  onActivate,
}: PosMenuItemTileProps) {
  const t = useTranslations();
  return (
    <button
      type="button"
      disabled={!item.available}
      onClick={() => onActivate(item)}
      data-pos-action="quick-add"
      aria-label={`${name}, ${formatMinor(item.priceMinor, locale)}, ${t("pos.item.add", { defaultValue: "Add item" })}`}
      className={cn(
        "pos-tile focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50",
        largeControls && "p-0.5",
      )}
    >
      {item.imageUrl ? (
        <div
          className={cn(
            "theme-readable-media relative shrink-0 overflow-hidden bg-surface",
            largeControls ? "h-20" : "h-12",
          )}
        >
          {/* Arbitrary backend URLs: unoptimized avoids remote loader config. */}
          <Image
            src={item.imageUrl}
            alt={name}
            fill
            sizes={TILE_IMAGE_SIZES}
            loading="lazy"
            unoptimized
            className="size-full object-cover"
          />
          <div data-theme-media-content className="absolute left-2 top-2 z-10 flex flex-wrap gap-1">
            {item.isBestseller && (
              <span className="status-badge status-warning px-1.5 py-0 text-micro">
                {t("pos.best", { defaultValue: "Bestseller" })}
              </span>
            )}
            {!item.available && (
              <span className="status-badge status-danger px-1.5 py-0 text-micro">
                {t("pos.item.unavailable", { defaultValue: "Unavailable" })}
              </span>
            )}
          </div>
          {count > 0 && (
            <span className="status-badge status-success absolute right-2 top-2 z-10 min-w-6 justify-center px-1.5 py-0 tabular-nums">
              {count}
            </span>
          )}
        </div>
      ) : null}

      <div className={cn("flex flex-1 flex-col gap-0.5", largeControls ? "p-2" : "p-1.5")}>
        {!item.imageUrl && (item.isBestseller || !item.available || count > 0) ? (
          <div className="flex flex-wrap gap-1">
            {item.isBestseller && (
              <span className="status-badge status-warning px-1.5 py-0 text-micro">
                {t("pos.best", { defaultValue: "Bestseller" })}
              </span>
            )}
            {!item.available && (
              <span className="status-badge status-danger px-1.5 py-0 text-micro">
                {t("pos.item.unavailable", { defaultValue: "Unavailable" })}
              </span>
            )}
            {count > 0 && (
              <span className="status-badge status-success min-w-6 justify-center px-1.5 py-0 tabular-nums">
                {count}
              </span>
            )}
          </div>
        ) : null}
        <div className="flex items-start gap-1.5">
          <span
            className={cn(
              "mt-0.5 grid size-3.5 shrink-0 place-items-center rounded-xs border-[length:var(--border-width-strong)]",
              item.isVeg ? "border-success text-success" : "border-danger text-danger",
            )}
            aria-label={item.isVeg
              ? t("pos.item.veg", { defaultValue: "Vegetarian" })
              : t("pos.item.nonVeg", { defaultValue: "Non-vegetarian" })}
          >
            <span className="size-1 rounded-full bg-current" />
          </span>
          <h3
            title={name}
            className={cn(
              "line-clamp-2 min-w-0 font-semibold leading-tight text-foreground",
              largeControls ? "text-xs" : "text-[11px]",
            )}
          >
            {name}
          </h3>
        </div>
        {item.description && (
          <p className="line-clamp-1 text-[10px] leading-snug text-muted">{item.description}</p>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <strong
            className={cn(
              "font-semibold tabular-nums text-foreground",
              largeControls ? "text-sm" : "text-xs",
            )}
          >
            {formatMinor(item.priceMinor, locale)}
          </strong>
          <span
            aria-hidden
            className={cn(
              "grid shrink-0 place-items-center rounded-[var(--radius-sm)] bg-primary text-primary-contrast",
              largeControls ? "size-9" : "size-7",
            )}
          >
            <Plus size={largeControls ? 18 : 16} aria-hidden />
          </span>
        </div>
      </div>
    </button>
  );
});

export default PosMenuItemTile;
