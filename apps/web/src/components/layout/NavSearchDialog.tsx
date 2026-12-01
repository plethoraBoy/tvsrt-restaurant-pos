"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { PERMISSIONS } from "@restaurant-pos/shared";
import {
  BookOpen,
  ClipboardList,
  CornerDownLeft,
  Package,
  Search,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@restaurant-pos/ui";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import {
  matchesNavSearch,
  navigationSections,
  navTarget,
  type NavEntry,
  type NavSection,
} from "@/config/navigation";

type EntityType = "order" | "customer" | "menuItem" | "ingredient";

type SearchResult = {
  key: string;
  kind: "navigation" | "entity";
  entityType?: EntityType;
  entry?: NavEntry;
  href?: string;
  icon: LucideIcon;
  label: string;
  meta: string;
  sectionLabel: string;
};

type LooseRow = Record<string, unknown>;

type EntityCandidate = {
  id: string;
  label: string;
  detail: string;
  search: readonly string[];
  status?: string;
};

const allowAllPermissions = () => true;
const ENTITY_DEBOUNCE_MS = 200;
const ENTITY_GROUP_LIMIT = 6;
const ENTITY_TOTAL_LIMIT = 12;

function isRecord(value: unknown): value is LooseRow {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function rowsFrom(value: unknown): LooseRow[] {
  let source: unknown[] = [];
  if (Array.isArray(value)) {
    source = value;
  } else if (isRecord(value)) {
    if (Array.isArray(value.items)) source = value.items;
    else if (Array.isArray(value.data)) source = value.data;
  }
  return source.filter(isRecord);
}

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const result = text(value);
    if (result) return result;
  }
  return "";
}

function nested(record: unknown, key: string): unknown {
  return isRecord(record) ? record[key] : undefined;
}

function matchesNeedle(candidate: EntityCandidate, needle: string): boolean {
  return candidate.search.some((value) => value.toLocaleLowerCase().includes(needle));
}

function normalizeOrder(row: LooseRow): EntityCandidate | null {
  const id = firstText(row.id, row.orderNumber);
  if (!id) return null;
  const orderNumber = firstText(row.orderNumber, id);
  const status = firstText(row.status);
  const tableNumber = firstText(nested(row.table, "number"), row.tableNumber);
  const customer = isRecord(row.customer) ? row.customer : undefined;
  const customerName = firstText(nested(customer, "name"), row.customerName, row.customer);
  const customerPhone = firstText(nested(customer, "phone"), row.customerPhone);

  return {
    id,
    label: orderNumber,
    detail: [status, tableNumber, customerName, customerPhone].filter(Boolean).join(" · "),
    search: [orderNumber, tableNumber, status, customerName, customerPhone],
    status,
  };
}

function normalizeCustomer(row: LooseRow): EntityCandidate | null {
  const id = firstText(row.id);
  if (!id) return null;
  const name = firstText(row.name);
  const phone = firstText(row.phone);
  const email = firstText(row.email);

  return {
    id,
    label: name || phone || email || id,
    detail: [phone, email].filter(Boolean).join(" · "),
    search: [name, phone, email],
  };
}

function normalizeMenuItem(row: LooseRow): EntityCandidate | null {
  const id = firstText(row.id);
  if (!id) return null;
  const name = firstText(row.name);
  const nameTa = firstText(row.nameTa);
  const category = isRecord(row.category) ? row.category : undefined;
  const categoryName = firstText(nested(category, "name"), nested(category, "nameTa"));
  const sku = firstText(row.sku);

  return {
    id,
    label: name || nameTa || id,
    detail: [categoryName, sku].filter(Boolean).join(" · "),
    search: [name, nameTa, categoryName, sku],
  };
}

function normalizeInventory(row: LooseRow): EntityCandidate | null {
  const ingredient = isRecord(row.ingredient) ? row.ingredient : undefined;
  const id = firstText(row.ingredientId, nested(ingredient, "id"), row.id);
  if (!id) return null;
  const name = firstText(nested(ingredient, "name"), row.name, row.ingredientName);
  const nameTa = firstText(nested(ingredient, "nameTa"), row.nameTa);
  const unit = firstText(row.unit, nested(ingredient, "unit"));

  return {
    id,
    label: name || nameTa || id,
    detail: unit,
    search: [name, nameTa, unit],
  };
}

function optionIdFor(result: SearchResult): string {
  if (result.kind === "navigation" && result.entry) {
    return `nav-search-option-${result.entry.id}`;
  }
  return `nav-search-option-${result.key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

export default function NavSearchDialog({
  open,
  onOpenChange,
  sections,
  can = allowAllPermissions,
  onOpenNotifications,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Array<NavSection & { label: string; items: Array<NavEntry & { label: string }> }>;
  can?: (permission?: string | null) => boolean;
  onOpenNotifications: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [lastOpen, setLastOpen] = useState(open);

  const needle = query.trim().toLocaleLowerCase();
  const entityNeedle = debouncedQuery.trim().toLocaleLowerCase();
  const entityReady = needle.length > 0 && needle === entityNeedle;

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.search(entityNeedle),
    queryFn: async () => (await api.get<{ items: unknown[] }>("/orders")).data.items ?? [],
    enabled: can(PERMISSIONS.orders.view) && entityReady,
    ...queryOptionsFor("orders"),
    staleTime: 60_000,
    retry: false,
  });
  const customersQuery = useQuery({
    queryKey: queryKeys.customers.search(entityNeedle),
    queryFn: async () =>
      (await api.get<unknown>("/customers", { params: { search: entityNeedle } })).data,
    enabled: can(PERMISSIONS.customers.view) && entityReady && entityNeedle.length >= 2,
    ...queryOptionsFor("customers"),
    staleTime: 30_000,
    retry: false,
  });
  const menuItemsQuery = useQuery({
    queryKey: queryKeys.menu.items({ source: "nav-search" }),
    queryFn: async () => (await api.get<unknown>("/menu-items")).data,
    enabled: can(PERMISSIONS.menu.view) && entityReady,
    ...queryOptionsFor("menu"),
    staleTime: 120_000,
    retry: false,
  });
  const inventoryQuery = useQuery({
    queryKey: ["nav-search", "ingredients-inventory"],
    queryFn: async () => (await api.get<unknown>("/ingredients/inventory")).data,
    enabled: can(PERMISSIONS.inventory.view) && entityReady,
    staleTime: 60_000,
    retry: false,
  });

  // Only deep link to status queues that the nav registry already exposes.
  const orderStatusHashes = useMemo(() => {
    const hashes = new Set<string>();
    const entries: NavEntry[] = [
      ...navigationSections.flatMap((section) => section.items),
      ...sections.flatMap((section) => section.items),
    ];
    for (const entry of entries) {
      const target = navTarget(entry.to ?? "");
      if (target.path === "/orders" && target.hash) {
        hashes.add(target.hash.toLocaleUpperCase());
      }
    }
    return hashes;
  }, [sections]);

  const entityTypeLabels = useMemo<Record<EntityType, string>>(
    () => ({
      order: t("app.shell.searchTypes.order"),
      customer: t("app.shell.searchTypes.customer"),
      menuItem: t("app.shell.searchTypes.menuItem"),
      ingredient: t("app.shell.searchTypes.ingredient"),
    }),
    [t],
  );
  const recordsLabel = t("app.shell.entityResults");

  const results = useMemo<SearchResult[]>(() => {
    const seen = new Set<string>();
    const flat: SearchResult[] = [];

    for (const section of sections) {
      for (const entry of section.items) {
        // A custom theme section can duplicate a built-in destination. Surface
        // each route/action once while keeping hash deep links distinct.
        const key = entry.to ?? `action:${entry.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (matchesNavSearch(entry, entry.label, section.label, query)) {
          flat.push({
            key,
            kind: "navigation",
            entry,
            icon: entry.icon,
            label: entry.label,
            meta: section.label,
            sectionLabel: section.label,
          });
        }
      }
    }

    if (!entityReady) return flat;

    const orderCandidates = rowsFrom(ordersQuery.data)
      .map(normalizeOrder)
      .filter((row): row is EntityCandidate => Boolean(row));
    const customerCandidates = rowsFrom(customersQuery.data)
      .map(normalizeCustomer)
      .filter((row): row is EntityCandidate => Boolean(row));
    const menuCandidates = rowsFrom(menuItemsQuery.data)
      .map(normalizeMenuItem)
      .filter((row): row is EntityCandidate => Boolean(row));
    const ingredientCandidates = rowsFrom(inventoryQuery.data)
      .map(normalizeInventory)
      .filter((row): row is EntityCandidate => Boolean(row));

    let entityCount = 0;
    const appendEntities = (
      entityType: EntityType,
      icon: LucideIcon,
      candidates: readonly EntityCandidate[],
    ) => {
      let added = 0;
      for (const candidate of candidates) {
        if (added >= ENTITY_GROUP_LIMIT || entityCount >= ENTITY_TOTAL_LIMIT) break;
        if (!matchesNeedle(candidate, entityNeedle)) continue;
        const key = `entity:${entityType}:${candidate.id}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const statusKey = candidate.status?.toLocaleUpperCase() ?? "";
        const href =
          entityType === "order"
            ? statusKey && orderStatusHashes.has(statusKey)
              ? `/orders#${statusKey}`
              : "/orders"
            : entityType === "customer"
              ? "/customers"
              : entityType === "menuItem"
                ? "/menu"
                : "/inventory#stock";

        flat.push({
          key,
          kind: "entity",
          entityType,
          href,
          icon,
          label: candidate.label,
          meta: [recordsLabel, entityTypeLabels[entityType], candidate.detail]
            .filter(Boolean)
            .join(" · "),
          sectionLabel: recordsLabel,
        });
        added += 1;
        entityCount += 1;
      }
    };

    appendEntities("order", ClipboardList, orderCandidates);
    appendEntities("customer", Users, customerCandidates);
    appendEntities("menuItem", BookOpen, menuCandidates);
    appendEntities("ingredient", Package, ingredientCandidates);

    return flat;
  }, [
    sections,
    query,
    entityReady,
    entityNeedle,
    ordersQuery.data,
    customersQuery.data,
    menuItemsQuery.data,
    inventoryQuery.data,
    orderStatusHashes,
    entityTypeLabels,
    recordsLabel,
  ]);

  // Reset the palette when it is opened from the header or the ⌘K shortcut.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setQuery("");
      setDebouncedQuery("");
      setSelected(0);
    }
  }

  const activeIndex = Math.min(selected, Math.max(results.length - 1, 0));

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedQuery(query.trim()), ENTITY_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const activate = (result: SearchResult | undefined) => {
    if (!result) return;
    onOpenChange(false);
    if (result.kind === "entity") {
      if (result.href) router.push(result.href);
      return;
    }
    const entry = result.entry;
    if (!entry) return;
    if (entry.action === "notifications") {
      onOpenNotifications();
      return;
    }
    if (entry.to) router.push(entry.to);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelected(results.length ? (activeIndex + 1) % results.length : 0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelected(results.length ? (activeIndex - 1 + results.length) % results.length : 0);
    } else if (event.key === "Home") {
      event.preventDefault();
      setSelected(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setSelected(Math.max(results.length - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      activate(results[activeIndex]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common.actions.close")} className="max-w-2xl p-0">
        <DialogHeader className="border-b border-line p-5 pr-12">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Search size={16} aria-hidden />
            {t("common.actions.search")}
          </DialogTitle>
        </DialogHeader>
        <div className="p-5 pt-0">
          <div className="relative mt-4">
            <Search
              size={16}
              className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={t("app.shell.searchPlaceholder")}
              className="control-input w-full ps-9"
              aria-label={t("common.actions.search")}
              role="combobox"
              aria-expanded="true"
              aria-controls="nav-search-results"
              aria-activedescendant={
                results[activeIndex] ? optionIdFor(results[activeIndex]) : undefined
              }
              autoComplete="off"
            />
          </div>
          <p className="mt-2 text-micro text-muted">{t("app.shell.searchHint")}</p>
          <ul
            id="nav-search-results"
            role="listbox"
            aria-label={t("app.shell.searchResults")}
            className="mt-3 max-h-[var(--layout-search-results-max-height)] space-y-1 overflow-y-auto"
          >
            {results.map((result, index) => {
              const Icon = result.icon;
              const active = index === activeIndex;
              return (
                <li
                  key={result.key}
                  id={optionIdFor(result)}
                  role="option"
                  aria-selected={active}
                  className={cn(
                    "nav-search-result flex cursor-pointer items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-sm transition-colors",
                    active && "nav-search-result--active bg-sidebar-active text-sidebar-foreground",
                    !active && "hover:bg-surface",
                  )}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => activate(result)}
                >
                  <Icon size={16} className="shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{result.label}</span>
                  <span className="nav-search-result__meta hidden shrink-0 text-micro text-muted sm:block">
                    {result.meta}
                  </span>
                  {active ? <CornerDownLeft size={14} className="shrink-0 text-muted" aria-hidden /> : null}
                </li>
              );
            })}
            {results.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted">
                {t("app.shell.noMatchingScreens")}
              </li>
            ) : null}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  );
}
