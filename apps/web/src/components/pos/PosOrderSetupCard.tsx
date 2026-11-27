"use client";

import { ORDER_TYPES, type OrderType } from "@restaurant-pos/types";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@restaurant-pos/ui";
import { ChevronDown, CircleUserRound, ClipboardList, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import type { FloorRecord } from "@/hooks/usePosData";
import { selectCart, useCartSelector, type PosCustomer } from "@/store/cartStore";

const ORDER_TYPE_KEYS: Record<OrderType, string> = {
  DINE_IN: "dineIn",
  TAKEAWAY: "takeaway",
  PICKUP: "pickup",
  DELIVERY: "delivery",
  COUNTER: "counter",
  ONLINE: "online",
};

export interface PosOrderSetupCardProps {
  floors: FloorRecord[];
  customers: PosCustomer[];
  largeControls?: boolean;
  activeDraftLabel?: string;
  className?: string;
}

/**
 * A single-line order setup bar. It sits above the menu column rather than in
 * its own tall column, so the whole terminal height stays usable for the menu
 * and Current order.
 */
export default function PosOrderSetupCard({
  floors,
  customers,
  largeControls = false,
  activeDraftLabel,
  className,
}: PosOrderSetupCardProps) {
  const t = useTranslations();
  const cart = useCartSelector(selectCart);
  const [customerSearch, setCustomerSearch] = useState("");
  const [showCustomers, setShowCustomers] = useState(false);

  const tables = useMemo(() => floors.flatMap((floor) => floor.tables ?? []), [floors]);
  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    if (!query) return customers.slice(0, 6);
    return customers
      .filter((customer) =>
        `${customer.name} ${customer.phone ?? ""}`.toLowerCase().includes(query),
      )
      .slice(0, 6);
  }, [customers, customerSearch]);

  const selectedTable = tables.find((table) => table.id === cart.tableId);
  const selectTableLabel = t("pos.cart.selectTable");
  const tableOptionLabel = (table: (typeof tables)[number]) =>
    t("pos.tableOption", {
      number: table.number,
      capacity: table.capacity,
      status: t(`tables.status.${table.status}`, { defaultValue: table.status }),
    });
  const controlHeight = largeControls ? "h-12 text-sm" : "h-9 text-xs";

  return (
    <section
      aria-label={t("pos.setup.title", { defaultValue: "Order setup" })}
      data-pos-setup
      className={cn("card flex min-h-0 flex-col", className)}
    >
      <div className="flex min-h-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 bg-surface p-2">
        <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted">
          <ClipboardList size={16} aria-hidden />
          <span className="hidden sm:inline">{t("pos.setup.title", { defaultValue: "Order setup" })}</span>
        </div>

        <Tabs
          value={cart.orderType}
          onValueChange={(value) => cart.setOrderType(value as OrderType)}
          variant="secondary"
          align="start"
          className="min-w-0 max-w-full flex-1"
        >
          <TabsList
            label={t("pos.cart.orderType", { defaultValue: "Order type" })}
            className="max-w-full flex-nowrap overflow-x-auto pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {ORDER_TYPES.map((type) => (
              <TabsTrigger
                key={type}
                value={type}
                className={cn("shrink-0 justify-center px-2", controlHeight)}
              >
                {t(`pos.orderTypes.${ORDER_TYPE_KEYS[type]}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {cart.orderType === "DINE_IN" && (
          <Dropdown
            selectionMode="single"
            selectedKeys={new Set(cart.tableId ? [cart.tableId] : [""])}
            onSelectionChange={(keys) => cart.setTableId([...keys][0] || undefined)}
          >
            <DropdownTrigger
              className={cn(
                controlHeight,
                "flex min-w-[8rem] max-w-[12rem] items-center justify-between gap-2 rounded-[var(--radius-md)] border border-line bg-card px-2.5 text-left",
              )}
            >
              <span className="min-w-0 truncate">
                {selectedTable ? tableOptionLabel(selectedTable) : selectTableLabel}
              </span>
              <ChevronDown size={14} aria-hidden className="shrink-0 text-muted" />
            </DropdownTrigger>
            <DropdownContent label={t("common.labels.table")}>
              <DropdownItem id="" onSelect={() => cart.setTableId(undefined)}>
                {selectTableLabel}
              </DropdownItem>
              {tables.map((table) => (
                <DropdownItem key={table.id} id={table.id} onSelect={() => cart.setTableId(table.id)}>
                  {tableOptionLabel(table)}
                </DropdownItem>
              ))}
            </DropdownContent>
          </Dropdown>
        )}

        <div className="relative w-full sm:w-44">
          <div className="flex items-center overflow-hidden rounded-[var(--radius-md)] border border-line bg-card transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <CircleUserRound size={14} aria-hidden className="ml-2 shrink-0 text-muted" />
            <input
              className={cn("min-w-0 flex-1 bg-transparent px-1.5 outline-none placeholder:text-muted", controlHeight)}
              value={showCustomers ? customerSearch : (cart.customerName ?? "")}
              onFocus={() => setShowCustomers(true)}
              onChange={(event) => {
                setCustomerSearch(event.target.value);
                setShowCustomers(true);
              }}
              placeholder={t("pos.cart.searchCustomer")}
              aria-label={t("pos.cart.searchCustomer")}
            />
            {cart.customerId && (
              <button
                type="button"
                className="btn-ghost size-8 shrink-0 p-0 text-danger hover:bg-danger-bg hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                onClick={() => {
                  cart.setCustomer(undefined);
                  setCustomerSearch("");
                  setShowCustomers(false);
                }}
                aria-label={t("pos.cart.noCustomer")}
              >
                <X size={14} aria-hidden />
              </button>
            )}
          </div>
          {showCustomers && (
            <div
              className="dropdown__popover absolute inset-x-0 top-full z-30 mt-1.5 max-h-56 space-y-0.5"
              role="listbox"
            >
              <button
                type="button"
                role="option"
                aria-selected={!cart.customerId}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  cart.setCustomer(undefined);
                  setCustomerSearch("");
                  setShowCustomers(false);
                }}
                className={cn(
                  "dropdown__item",
                  !cart.customerId ? "bg-accent text-primary" : "text-muted",
                )}
              >
                {t("pos.cart.noCustomer")}
              </button>
              {filteredCustomers.map((customer) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={cart.customerId === customer.id}
                  key={customer.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    cart.setCustomer(customer);
                    setCustomerSearch(customer.name);
                    setShowCustomers(false);
                  }}
                  className={cn(
                    "dropdown__item justify-between",
                    cart.customerId === customer.id ? "bg-accent text-primary" : "text-foreground",
                  )}
                >
                  <span>{customer.name}</span>
                  {customer.phone && (
                    <small className="text-micro font-medium text-muted tabular-nums">{customer.phone}</small>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {activeDraftLabel && (
          <span className="status-badge status-info max-w-[12rem] truncate px-2 py-1 text-caption font-semibold">
            {activeDraftLabel}
          </span>
        )}
      </div>
    </section>
  );
}
