"use client";

import { localizedItemName, type PosMenuItemView } from "@restaurant-pos/pos-core";
import {
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  VerticalTabs,
  VerticalTabsList,
  VerticalTabsTrigger,
} from "@restaurant-pos/ui";
import { AlertCircle, Barcode, LoaderCircle, Plus, Search, UtensilsCrossed, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { cn } from "@/lib/cn";
import type { CategoryRecord } from "@/hooks/usePosData";
import PosMenuItemTile from "./PosMenuItemTile";

/** Chunk size keeps the DOM small on large catalogues without a virtualizer. */
const PAGE_SIZE = 64;

export interface PosMenuGridProps {
  items: PosMenuItemView[];
  categories: CategoryRecord[];
  categoryId?: string;
  onCategoryChange: (id?: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
  /** Server-side lookup is intentionally absent; the terminal matches locally. */
  onBarcode?: (code: string) => void;
  barcodeMessage?: string | null;
  categoryCounts?: { all: number; byCategory: Record<string, number> };
  onSelect: (item: PosMenuItemView) => void;
  /** Immediate add for items that need no choices; falls back to onSelect. */
  onQuickAdd?: (item: PosMenuItemView) => void;
  cartCounts: Record<string, number>;
  largeControls?: boolean;
  className?: string;
}

export default function PosMenuGrid({
  items,
  categories,
  categoryId,
  onCategoryChange,
  search,
  onSearchChange,
  loading,
  error = false,
  onRetry,
  onBarcode,
  barcodeMessage,
  categoryCounts,
  onSelect,
  onQuickAdd,
  cartCounts,
  largeControls = false,
  className,
}: PosMenuGridProps) {
  const t = useTranslations();
  const locale = useLocale();
  const [verticalCategories, setVerticalCategories] = useState(false);
  const [barcode, setBarcode] = useState("");
  // Deriving the page from a filter key avoids a setState-in-effect cascade.
  const filterKey = `${categoryId}|${search}`;
  const [pageState, setPageState] = useState({ key: filterKey, count: PAGE_SIZE });
  const visibleCount = pageState.key === filterKey ? pageState.count : PAGE_SIZE;

  useEffect(() => {
    const sync = () => setVerticalCategories(window.innerWidth >= 1024);
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  // The desktop keyboard-wedge scanner reports codes over the validated bridge.
  useEffect(() => {
    const scanner = (
      window as Window & {
        posDesktop?: { scanner?: { onScan(listener: (event: { code?: string }) => void): () => void } };
      }
    ).posDesktop?.scanner;
    if (!scanner?.onScan) return;
    return scanner.onScan((event) => {
      const code = typeof event?.code === "string" ? event.code.trim() : "";
      if (code) onBarcode?.(code);
    });
  }, [onBarcode]);

  const visibleItems = useMemo(() => items.slice(0, visibleCount), [items, visibleCount]);
  const hiddenCount = Math.max(0, items.length - visibleItems.length);
  const activate = useCallback(
    (item: PosMenuItemView) => (onQuickAdd ?? onSelect)(item),
    [onQuickAdd, onSelect],
  );

  const submitBarcode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = barcode.trim();
    if (!code) return;
    onBarcode?.(code);
    setBarcode("");
  };

  const countLabel = (id: string | undefined) => {
    const count = !id ? (categoryCounts?.all ?? items.length) : (categoryCounts?.byCategory[id] ?? 0);
    // An empty catalogue must read "All", never "All0".
    return count > 0 ? String(count) : null;
  };

  return (
    <section
      aria-label={t("pos.title", { defaultValue: "Point of sale" })}
      className={cn(
        "card grid min-h-0 min-w-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden lg:grid-cols-[var(--layout-pos-menu-rail-width-md)_minmax(0,1fr)] lg:grid-rows-1 xl:grid-cols-[var(--layout-pos-menu-rail-width-lg)_minmax(0,1fr)]",
        className,
      )}
    >
      <div className="flex min-h-0 min-w-0 flex-col gap-2 border-b border-line bg-surface p-3 lg:border-b-0 lg:border-r lg:p-3">
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-line bg-card px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40">
          <Search size={largeControls ? 18 : 16} aria-hidden className="shrink-0 text-muted" />
          <input
            data-pos-search
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t("pos.searchPlaceholder", { defaultValue: "Search menu" })}
            aria-label={t("pos.searchPlaceholder", { defaultValue: "Search menu" })}
            title={t("pos.searchPlaceholder", { defaultValue: "Search menu" })}
            className={cn(
              "min-w-[5rem] flex-1 bg-transparent text-foreground outline-none placeholder:text-muted",
              largeControls ? "h-12 text-sm" : "h-10 text-sm",
            )}
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label={t("common.actions.close", { defaultValue: "Clear search" })}
              className="btn-ghost size-8 shrink-0 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <X size={16} aria-hidden />
            </button>
          )}
        </div>

        {onBarcode && (
          <form onSubmit={submitBarcode} className="flex min-w-0 items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-md)] border border-line bg-card px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40">
              <Barcode size={largeControls ? 18 : 16} aria-hidden className="shrink-0 text-muted" />
              <input
                data-pos-barcode
                inputMode="text"
                autoComplete="off"
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                placeholder={t("pos.barcode.placeholderShort", { defaultValue: "Scan or enter code" })}
                aria-label={t("pos.barcode.placeholder", { defaultValue: "Scan or enter SKU / barcode" })}
                title={t("pos.barcode.placeholder", { defaultValue: "Scan or enter SKU / barcode" })}
                className="h-10 min-w-[5rem] flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted"
              />
            </div>
            <button
              type="submit"
              className="btn-secondary h-10 shrink-0 px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              aria-label={t("pos.barcode.add", { defaultValue: "Add by code" })}
            >
              <Plus size={16} aria-hidden />
            </button>
          </form>
        )}
        {barcodeMessage && (
          <p className="text-caption font-medium text-danger" role="status" aria-live="polite">
            {barcodeMessage}
          </p>
        )}

        {verticalCategories ? (
          <VerticalTabs
            value={categoryId ?? ""}
            onValueChange={(value) => onCategoryChange(value || undefined)}
            className="min-h-0"
          >
            <VerticalTabsList label={t("pos.categories", { defaultValue: "Categories" })} className="min-h-0 gap-1.5">
              <VerticalTabsTrigger
                value=""
                className={cn("shrink-0 justify-between", largeControls ? "h-12 px-4 text-sm" : "h-8 px-3 text-xs")}
              >
                <span className="truncate">{t("pos.all", { defaultValue: "All" })}</span>
                {countLabel(undefined) ? (
                  <span className="tabular-nums text-muted" aria-hidden>{countLabel(undefined)}</span>
                ) : null}
              </VerticalTabsTrigger>
              {categories.map((category) => {
                const count = categoryCounts?.byCategory[category.id] ?? 0;
                return (
                  <VerticalTabsTrigger
                    key={category.id}
                    value={category.id}
                    data-empty={count === 0 ? "true" : undefined}
                    title={count === 0 ? t("common.states.noResults", { defaultValue: "No items" }) : undefined}
                    className={cn("shrink-0 justify-between", largeControls ? "h-12 px-4 text-sm" : "h-8 px-3 text-xs")}
                  >
                    <span className="truncate">
                      {locale.startsWith("ta") && category.nameTa ? category.nameTa : category.name}
                    </span>
                    <span className={cn("tabular-nums", count === 0 ? "text-danger" : "text-muted")} aria-hidden>
                      {count}
                    </span>
                  </VerticalTabsTrigger>
                );
              })}
            </VerticalTabsList>
          </VerticalTabs>
        ) : (
          <Tabs
            value={categoryId ?? ""}
            onValueChange={(value) => onCategoryChange(value || undefined)}
            variant="secondary"
            align="start"
            className="min-h-0"
          >
            <TabsList
              label={t("pos.categories", { defaultValue: "Categories" })}
              className="min-h-0 gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <TabsTrigger
                value=""
                className={cn("shrink-0 justify-start", largeControls ? "h-12 px-4 text-sm" : "h-8 px-3 text-xs")}
              >
                <span className="truncate">{t("pos.all", { defaultValue: "All" })}</span>
                {countLabel(undefined) ? (
                  <span className="ml-1 tabular-nums text-muted" aria-hidden>{countLabel(undefined)}</span>
                ) : null}
              </TabsTrigger>
              {categories.map((category) => {
                const count = categoryCounts?.byCategory[category.id] ?? 0;
                return (
                  <TabsTrigger
                    key={category.id}
                    value={category.id}
                    data-empty={count === 0 ? "true" : undefined}
                    title={count === 0 ? t("common.states.noResults", { defaultValue: "No items" }) : undefined}
                    className={cn("shrink-0 justify-start", largeControls ? "h-12 px-4 text-sm" : "h-8 px-3 text-xs")}
                  >
                    <span className="truncate">
                      {locale.startsWith("ta") && category.nameTa ? category.nameTa : category.name}
                    </span>
                    <span className={cn("ml-1 tabular-nums", count === 0 ? "text-danger" : "text-muted")} aria-hidden>
                      {count}
                    </span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
        )}
      </div>

      <div className="min-h-0 min-w-0 overflow-y-auto bg-background p-2 sm:p-3">
        {error ? (
          <div
            className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-danger bg-danger-bg p-6 text-center text-danger"
            role="alert"
          >
            <AlertCircle size={18} aria-hidden />
            <p className="text-sm font-semibold">
              {t("common.states.error", { defaultValue: "Could not load the menu" })}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="btn-secondary h-11 px-4 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {t("common.actions.retry", { defaultValue: "Retry" })}
              </button>
            )}
          </div>
        ) : loading ? (
          <div
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(var(--layout-menu-tile-min-width),1fr))]"
            role="status"
            aria-label={t("common.states.loading", { defaultValue: "Loading menu" })}
          >
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="space-y-2 rounded-[var(--radius-md)] border border-line bg-card p-2" aria-hidden>
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
            <LoaderCircle className="sr-only" aria-hidden />
          </div>
        ) : items.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-line bg-card p-6 text-center text-muted">
            <span className="grid size-9 place-items-center rounded-[var(--radius-md)] bg-accent text-primary">
              <UtensilsCrossed size={18} aria-hidden />
            </span>
            <p className="text-sm font-semibold">
              {t("common.states.noResults", { defaultValue: "No items match this filter" })}
            </p>
          </div>
        ) : (
          <>
            <div
              className={cn(
                "grid gap-1.5",
                largeControls
                  ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
                  : "grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(var(--layout-menu-tile-min-width),1fr))]",
              )}
            >
              {visibleItems.map((item) => (
                <PosMenuItemTile
                  key={item.id}
                  item={item}
                  name={localizedItemName(item, locale)}
                  locale={locale}
                  count={cartCounts[item.id] ?? 0}
                  largeControls={largeControls}
                  onActivate={activate}
                />
              ))}
            </div>
            {hiddenCount > 0 && (
              <div className="flex justify-center py-3">
                <button
                  type="button"
                  onClick={() => setPageState({ key: filterKey, count: visibleCount + PAGE_SIZE })}
                  className="btn-secondary h-11 min-w-44 px-4 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  aria-label={t("pos.menu.loadMore", { defaultValue: "Load more items" })}
                >
                  {t("pos.menu.loadMore", { defaultValue: "Load more" })} · {hiddenCount}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
