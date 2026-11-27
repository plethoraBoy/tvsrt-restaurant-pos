"use client";

import { formatMinor, localizedItemName, type PosMenuItemView } from "@restaurant-pos/pos-core";
import {
  Badge,
  Button,
  Input,
  InputGroup,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
  VerticalTabs,
  VerticalTabsList,
  VerticalTabsTrigger,
} from "@restaurant-pos/ui";
import { Plus, Search, UtensilsCrossed, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import type { CategoryRecord } from "@/hooks/usePosData";

interface MenuBrowserProps {
  items: PosMenuItemView[];
  categories: CategoryRecord[];
  categoryId?: string;
  onCategoryChange: (id?: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  loading: boolean;
  onSelect: (item: PosMenuItemView) => void;
  cartCounts: Record<string, number>;
  className?: string;
}

export default function MenuBrowser({
  items,
  categories,
  categoryId,
  onCategoryChange,
  search,
  onSearchChange,
  loading,
  onSelect,
  cartCounts,
  className,
}: MenuBrowserProps) {
  const t = useTranslations();
  const locale = useLocale();
  // The vertical rail is a dedicated component and is only used on desktop;
  // narrow touch screens keep the horizontal capsule tabs.
  const [verticalCategories, setVerticalCategories] = useState(false);
  useEffect(() => {
    const sync = () => setVerticalCategories(window.innerWidth >= 1024);
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  return (
    <section
      aria-label={t("pos.title")}
      className={cn(
        "card grid min-h-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[var(--layout-pos-menu-rail-width-md)_minmax(0,1fr)] xl:grid-cols-[var(--layout-pos-menu-rail-width-lg)_minmax(0,1fr)] lg:grid-rows-1",
        className,
      )}
    >
      <div className="flex min-h-0 flex-col gap-3 border-b border-line bg-surface p-3 lg:border-b-0 lg:border-r">
        <InputGroup
          start={<Search size={16} aria-hidden className="shrink-0" />}
          end={
            search ? (
              <Button
                type="button"
                variant="ghost"
                isIconOnly
                size="icon-sm"
                onClick={() => onSearchChange("")}
                aria-label={t("common.actions.close")}
                className="mr-1 shrink-0"
              >
                <X size={16} aria-hidden />
              </Button>
            ) : undefined
          }
        >
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t("pos.searchPlaceholder")}
            aria-label={t("pos.searchPlaceholder")}
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted focus:ring-0"
          />
        </InputGroup>

        {verticalCategories ? (
          <VerticalTabs
            value={categoryId ?? ""}
            onValueChange={(value) => onCategoryChange(value || undefined)}
            className="min-h-0"
          >
            <VerticalTabsList label={t("pos.categories")} className="min-h-0 gap-1.5">
              <VerticalTabsTrigger value="" className="h-8 shrink-0 px-3 text-xs">
                {t("pos.all")}
              </VerticalTabsTrigger>
              {categories.map((category) => (
                <VerticalTabsTrigger key={category.id} value={category.id} className="h-8 shrink-0 px-3 text-xs">
                  {locale.startsWith("ta") && category.nameTa ? category.nameTa : category.name}
                </VerticalTabsTrigger>
              ))}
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
              label={t("pos.categories")}
              className="min-h-0 gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <TabsTrigger value="" className="h-8 shrink-0 justify-start px-3 text-xs">
                {t("pos.all")}
              </TabsTrigger>
              {categories.map((category) => (
                <TabsTrigger key={category.id} value={category.id} className="h-8 shrink-0 justify-start px-3 text-xs">
                  {locale.startsWith("ta") && category.nameTa ? category.nameTa : category.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
      </div>

      <div className="min-h-0 overflow-y-auto bg-background p-3 sm:p-4">
        {loading ? (
          <div
            className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-line bg-card text-muted"
            aria-label={t("common.states.loading")}
          >
            <span className="grid size-9 place-items-center rounded-[var(--radius-md)] bg-accent text-primary">
              <Spinner size={18} />
            </span>
            <span className="text-xs font-semibold">{t("common.states.loading")}</span>
          </div>
        ) : items.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-line bg-card p-6 text-center text-muted">
            <span className="grid size-9 place-items-center rounded-[var(--radius-md)] bg-accent text-primary">
              <UtensilsCrossed size={18} aria-hidden />
            </span>
            <p className="text-sm font-semibold">{t("common.states.noResults")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(var(--layout-menu-tile-min-width),1fr))]">
            {items.map((item) => {
              const name = localizedItemName(item, locale);
              const count = cartCounts[item.id] ?? 0;
              return (
                <button
                  type="button"
                  key={item.id}
                  disabled={!item.available}
                  onClick={() => onSelect(item)}
                  className="pos-tile focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {/* Show media only for items that actually have an image. */}
                  {item.imageUrl ? (
                    <div className="theme-readable-media relative h-16 shrink-0 overflow-hidden bg-surface">
                      {/* Menu images come from the configured backend; plain img avoids remote loader config. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl}
                        alt={name}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                      <div data-theme-media-content className="absolute left-2 top-2 z-10 flex flex-wrap gap-1">
                        {item.isBestseller && (
                          <Badge tone="warning" size="sm" className="py-0">
                            {t("pos.best")}
                          </Badge>
                        )}
                        {!item.available && (
                          <Badge tone="danger" size="sm" className="py-0">
                            {t("pos.item.unavailable")}
                          </Badge>
                        )}
                      </div>
                      {count > 0 && (
                        <Badge
                          tone="success"
                          size="sm"
                          className="absolute right-2 top-2 z-10 min-w-6 justify-center py-0 tabular-nums"
                        >
                          {count}
                        </Badge>
                      )}
                    </div>
                  ) : null}

                  <div className="flex flex-1 flex-col gap-1 p-2.5">
                    {!item.imageUrl && (item.isBestseller || !item.available || count > 0) ? (
                      <div className="flex flex-wrap gap-1">
                        {item.isBestseller && (
                          <Badge tone="warning" size="sm" className="py-0">
                            {t("pos.best")}
                          </Badge>
                        )}
                        {!item.available && (
                          <Badge tone="danger" size="sm" className="py-0">
                            {t("pos.item.unavailable")}
                          </Badge>
                        )}
                        {count > 0 && (
                          <Badge tone="success" size="sm" className="min-w-6 justify-center py-0 tabular-nums">
                            {count}
                          </Badge>
                        )}
                      </div>
                    ) : null}
                    <div className="flex items-start gap-1.5">
                      <span
                        className={cn(
                          "mt-0.5 grid size-3.5 shrink-0 place-items-center rounded-xs border-[length:var(--border-width-strong)]",
                          item.isVeg ? "border-success text-success" : "border-danger text-danger",
                        )}
                        aria-label={item.isVeg ? t("pos.item.veg") : t("pos.item.nonVeg")}
                      >
                        <span className="size-1 rounded-full bg-current" />
                      </span>
                      <h3
                        title={name}
                        className="line-clamp-2 min-w-0 text-xs font-semibold leading-tight text-foreground"
                      >
                        {name}
                      </h3>
                    </div>
                    {item.description && (
                      <p className="line-clamp-1 text-caption leading-snug text-muted">
                        {item.description}
                      </p>
                    )}
                    <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
                      <strong className="text-sm font-semibold tabular-nums text-foreground">
                        {formatMinor(item.priceMinor, locale)}
                      </strong>
                      <span
                        aria-hidden
                        className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-primary text-primary-contrast"
                      >
                        <Plus size={16} aria-hidden />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
