"use client";

import {
  formatMinor,
  lineTotalMinor,
  localizedItemName,
  minorToRupeeInput,
  parseRupeesToMinor,
  type OrderTotals,
} from "@restaurant-pos/pos-core";
import { ORDER_TYPES, type OrderType } from "@restaurant-pos/types";
import {
  Badge,
  Button,
  CloseButton,
  EmptyState,
  Input,
  InputGroup,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
  TextArea,
} from "@restaurant-pos/ui";
import {
  Banknote,
  CircleUserRound,
  ClipboardList,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Truck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { cn } from "@/lib/cn";
import type { FloorRecord } from "@/hooks/usePosData";
import { selectCart, useCartSelector, type ChargeAmountKey, type PosCustomer } from "@/store/cartStore";
import { Stepper } from "./ui";

const ORDER_TYPE_KEYS: Record<OrderType, string> = {
  DINE_IN: "dineIn",
  TAKEAWAY: "takeaway",
  PICKUP: "pickup",
  DELIVERY: "delivery",
  COUNTER: "counter",
  ONLINE: "online",
};

interface CartPanelProps {
  locale: string;
  floors: FloorRecord[];
  customers: PosCustomer[];
  totals: OrderTotals | null;
  placing: boolean;
  onPlaceOrder: () => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
  className?: string;
}

const fieldClass = "control-input h-9 text-xs";
const labelClass = "field-label flex items-center gap-1.5";

export default function CartPanel({
  locale,
  floors,
  customers,
  totals,
  placing,
  onPlaceOrder,
  onNotify,
  className,
}: CartPanelProps) {
  const t = useTranslations();
  const cart = useCartSelector(selectCart);
  const [customerSearch, setCustomerSearch] = useState("");
  const [showCustomers, setShowCustomers] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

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

  const itemCount = cart.lines.reduce((sum, line) => sum + line.quantity, 0);
  const selectTableLabel = t("pos.cart.selectTable", { defaultValue: "Select table" });
  const tableOptionLabel = (table: (typeof tables)[number]) =>
    t("pos.tableOption", {
      number: table.number,
      capacity: table.capacity,
      status: t(`tables.status.${table.status}`, { defaultValue: table.status }),
    });

  const chargeFields: Array<{
    key: ChargeAmountKey;
    label: string;
    icon: typeof Banknote;
  }> = [
    { key: "orderDiscountMinor", label: t("pos.cart.discount"), icon: Banknote },
    { key: "serviceChargeMinor", label: t("pos.cart.serviceCharge"), icon: ClipboardList },
    { key: "deliveryChargeMinor", label: t("pos.cart.deliveryCharge"), icon: Truck },
  ];

  return (
    <>
      <aside
        aria-label={t("pos.cart.title")}
      className={cn("card flex min-h-0 flex-col", className)}
    >
      <header className="panel-header shrink-0 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-md)] bg-accent text-primary">
            <ShoppingBag size={18} aria-hidden />
          </span>
          <h2 className="section-title text-sm">{t("pos.cart.title")}</h2>
        </div>
        <Badge tone="info" className="tabular-nums">{itemCount}</Badge>
      </header>

      <div className="shrink-0 space-y-3 border-b border-line bg-surface p-3">
        <div>
          <div className={labelClass}>{t("orders.types.DINE_IN", { defaultValue: "Order type" })}</div>
          <Tabs
            value={cart.orderType}
            onValueChange={(value) => cart.setOrderType(value as OrderType)}
            variant="secondary"
            align="start"
          >
            <TabsList label={t("orders.types.DINE_IN", { defaultValue: "Order type" })}>
              {ORDER_TYPES.filter((type) => type !== "ONLINE").map((type) => (
                <TabsTrigger key={type} value={type} className="h-8 justify-center px-1 text-caption">
                  {t(`pos.orderTypes.${ORDER_TYPE_KEYS[type]}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {cart.orderType === "DINE_IN" && (
          <Select
            label={t("common.labels.table")}
            placeholder={selectTableLabel}
            value={cart.tableId ?? ""}
            options={tables.map((table) => ({
              id: table.id,
              label: tableOptionLabel(table),
              description: t(`tables.status.${table.status}`, { defaultValue: table.status }),
            }))}
            onChange={(value) => cart.setTableId(value || undefined)}
            className="[&_.field-label]:mb-1.5"
          />
        )}

        <div className="relative">
          <span className={labelClass}>
            <CircleUserRound size={14} aria-hidden /> {t("pos.cart.customer")}
          </span>
          <InputGroup
            end={
              cart.customerId ? (
                <CloseButton
                  variant="danger"
                  size="sm"
                  label={t("pos.cart.noCustomer")}
                  onClick={() => {
                    cart.setCustomer(undefined);
                    setCustomerSearch("");
                  }}
                  className="mr-1 shrink-0"
                />
              ) : undefined
            }
          >
            <Input
              className="h-9 min-w-0 flex-1 bg-transparent px-3 text-xs outline-none placeholder:text-muted focus:ring-0"
              value={showCustomers ? customerSearch : (cart.customerName ?? "")}
              onFocus={() => setShowCustomers(true)}
              onChange={(event) => {
                setCustomerSearch(event.target.value);
                setShowCustomers(true);
              }}
              placeholder={t("pos.cart.searchCustomer")}
              aria-label={t("pos.cart.searchCustomer")}
            />
          </InputGroup>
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
      </div>

      <div
        className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-background p-3"
        role="region"
        aria-label={t("pos.cart.title")}
        tabIndex={0}
      >
        {cart.lines.length === 0 ? (
          <EmptyState
            title={t("pos.cart.empty")}
            className="min-h-40 rounded-[var(--radius-md)] bg-card p-6 text-sm font-semibold text-muted"
          />
        ) : (
          cart.lines.map((line) => (
            <article
              className="rounded-[var(--radius-md)] border border-line bg-card p-2.5 transition-colors hover:border-primary/40"
              key={line.key}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 title={line.name} className="truncate text-sm font-semibold">
                    {localizedItemName(line, locale)}
                  </h3>
                  {line.variantName && (
                    <span className="mt-0.5 block text-caption text-muted">{line.variantName}</span>
                  )}
                  {line.addonNames.length > 0 && (
                    <span className="mt-0.5 block text-caption text-muted">{line.addonNames.join(", ")}</span>
                  )}
                  {line.notes && (
                    <span className="mt-0.5 block text-caption italic text-muted">“{line.notes}”</span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  isIconOnly
                  size="icon-sm"
                  className="shrink-0 text-danger hover:bg-danger-bg hover:text-danger"
                  onClick={() => cart.removeLine(line.key)}
                  aria-label={t("common.actions.delete")}
                >
                  <Trash2 size={16} aria-hidden />
                </Button>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <Stepper
                  compact
                  value={line.quantity}
                  onChange={(next) => cart.changeQuantity(line.key, next - line.quantity)}
                />
                <strong className="text-sm font-semibold tabular-nums">
                  {formatMinor(lineTotalMinor(line), locale)}
                </strong>
              </div>
            </article>
          ))
        )}
      </div>

      <div className="max-h-[62%] shrink-0 space-y-3 overflow-y-auto border-t border-line bg-card p-3">
        <label className="block">
          <span className={labelClass}>{t("pos.cart.notes")}</span>
          <TextArea
            className={cn(fieldClass, "h-auto min-h-0 resize-none py-2")}
            value={cart.notes}
            maxLength={1000}
            onChange={(event) => cart.setNotes(event.target.value)}
            placeholder={t("pos.cart.specialInstructions")}
            rows={2}
          />
        </label>

        <div className="grid grid-cols-3 gap-1.5">
          {chargeFields.map(({ key, label, icon: Icon }) => (
            <label
              key={key}
              className="space-y-1.5 rounded-[var(--radius-md)] border border-line bg-surface p-2 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20"
            >
              <span className="flex items-center gap-1 text-caption font-semibold text-muted">
                <Icon size={14} aria-hidden /> {label}
              </span>
              <Input
                type="number"
                min="0"
                step="0.01"
                className="h-auto w-full border-0 bg-transparent p-0 text-right text-xs font-semibold tabular-nums text-foreground outline-none focus:ring-0"
                value={minorToRupeeInput(cart.charges[key])}
                onChange={(event) => cart.setCharge(key, parseRupeesToMinor(event.target.value))}
                aria-label={label}
              />
            </label>
          ))}
        </div>

        <div className="pos-total-panel space-y-1.5 p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted">{t("pos.cart.subtotal")}</span>
            <span className="font-semibold tabular-nums">{formatMinor(totals?.subtotalMinor ?? 0, locale)}</span>
          </div>
          {(totals?.discountMinor ?? 0) > 0 && (
            <div className="flex items-center justify-between gap-2 text-xs text-success">
              <span>{t("pos.cart.discount")}</span>
              <span className="font-semibold tabular-nums">−{formatMinor(totals?.discountMinor ?? 0, locale)}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted">{t("pos.cart.tax")}</span>
            <span className="font-semibold tabular-nums">{formatMinor(totals?.taxMinor ?? 0, locale)}</span>
          </div>
          {(totals?.serviceChargeMinor ?? 0) > 0 && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted">{t("pos.cart.serviceCharge")}</span>
              <span className="font-semibold tabular-nums">{formatMinor(totals?.serviceChargeMinor ?? 0, locale)}</span>
            </div>
          )}
          {(totals?.deliveryChargeMinor ?? 0) > 0 && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted">{t("pos.cart.deliveryCharge")}</span>
              <span className="font-semibold tabular-nums">{formatMinor(totals?.deliveryChargeMinor ?? 0, locale)}</span>
            </div>
          )}
          <div className="mt-1 flex items-end justify-between gap-2 border-t border-line pt-2.5">
            <span className="text-sm font-semibold">{t("pos.cart.grandTotal")}</span>
            <strong className="metric-value mt-0 text-metric">
              {formatMinor(totals?.totalMinor ?? 0, locale)}
            </strong>
          </div>
        </div>

        {cart.held && (
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-warning/30 bg-warning-bg px-3 py-2 text-xs font-semibold text-warning">
            <span>{t("pos.cart.resume")}</span>
            <Button
              type="button"
              variant="tertiary"
              size="sm"
              className="h-auto p-0 underline underline-offset-2"
              onClick={() => {
                if (cart.resume()) onNotify(t("pos.messages.orderResumed"), "info");
              }}
            >
              {t("common.actions.confirm")}
            </Button>
          </div>
        )}

        <div className="space-y-2">
          <Button
            type="button"
            variant="primary"
            fullWidth
            className="h-12 justify-between px-4 text-sm"
            disabled={cart.lines.length === 0 || placing}
            onClick={onPlaceOrder}
          >
            {placing ? t("common.states.loading") : t("pos.cart.placeOrder")}
            {!placing && totals && <span className="tabular-nums">{formatMinor(totals.totalMinor, locale)}</span>}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-9 px-3 text-xs"
              disabled={cart.lines.length === 0}
              onClick={() => {
                if (cart.hold()) onNotify(t("pos.messages.orderHeld"), "info");
              }}
            >
              {t("pos.cart.hold")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-9 px-3 text-xs"
              disabled={cart.lines.length === 0 && !cart.notes}
              onClick={() => setConfirmClear(true)}
            >
              <RotateCcw size={14} aria-hidden /> {t("pos.cart.clear")}
            </Button>
          </div>
        </div>
      </div>
      </aside>

      <ConfirmationDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        onConfirm={() => {
          cart.clear();
          onNotify(t("pos.cart.clear"), "info");
          setConfirmClear(false);
        }}
        title={`${t("pos.cart.clear")}?`}
        description={t("pos.cart.title")}
        recordName={t("pos.cart.title")}
        recordId={cart.held ? "held-cart" : "current-cart"}
        module={t("pos.cart.title")}
        level="warning"
        confirmLabel={t("pos.cart.clear")}
        cancelLabel={t("common.actions.cancel")}
        closeLabel={t("common.actions.close")}
      />
    </>
  );
}
