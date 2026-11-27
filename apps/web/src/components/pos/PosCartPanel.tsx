"use client";

import {
  formatMinor,
  minorToRupeeInput,
  parseRupeesToMinor,
  type OrderTotals,
} from "@restaurant-pos/pos-core";
import {
  Banknote,
  ClipboardList,
  Printer,
  RotateCcw,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { cn } from "@/lib/cn";
import type { FloorRecord } from "@/hooks/usePosData";
import type { PrinterStatus } from "@/lib/pos/hardware";
import type { PosPaymentMethod } from "@/lib/pos/checkout";
import { selectCart, useCartSelector, type ChargeAmountKey } from "@/store/cartStore";
import PosCartLine from "./PosCartLine";
import PosCheckoutPanel, { type CheckoutOrder } from "./PosCheckoutPanel";
import PosPrintActions, { type PrintableTicket } from "./PosPrintActions";

export interface PosCartPanelProps {
  locale: string;
  floors: FloorRecord[];
  totals: OrderTotals | null;
  placing: boolean;
  onPlaceOrder: () => void;
  onHold: () => void;
  onSaveAndPrint: () => void;
  onClear: () => void;
  largeControls?: boolean;
  activeDraftLabel?: string;
  orderNumber?: string;
  lastTicket?: PrintableTicket;
  billReady?: boolean;
  onPrintBill?: () => void;
  printer?: PrinterStatus;
  printerMessage?: string;
  onPrintKot?: () => void | Promise<void>;
  /** Checkout props are optional so existing dense cart tests stay isolated. */
  order?: CheckoutOrder | null;
  paymentRecorded?: boolean;
  paying?: boolean;
  paymentError?: string | null;
  paymentMethod?: PosPaymentMethod;
  onPaymentMethodChange?: (method: PosPaymentMethod) => void;
  onRecordPayment?: (method: PosPaymentMethod, amountMinor: number) => void;
  onRetryPayment?: () => void;
  receiptFormat?: "58mm" | "80mm" | "A4";
  onReceiptFormatChange?: (format: "58mm" | "80mm" | "A4") => void;
  className?: string;
}

export default function PosCartPanel({
  locale,
  floors,
  totals,
  placing,
  onPlaceOrder,
  onHold,
  onSaveAndPrint,
  onClear,
  largeControls = false,
  activeDraftLabel,
  orderNumber,
  lastTicket,
  billReady = false,
  onPrintBill = () => undefined,
  printer = "unavailable",
  printerMessage,
  onPrintKot,
  order = null,
  paymentRecorded = false,
  paying = false,
  paymentError = null,
  paymentMethod = "CASH",
  onPaymentMethodChange,
  onRecordPayment,
  onRetryPayment,
  receiptFormat,
  onReceiptFormatChange,
  className,
}: PosCartPanelProps) {
  const t = useTranslations();
  const cart = useCartSelector(selectCart);
  const [confirmClear, setConfirmClear] = useState(false);

  const itemCount = useMemo(
    () => cart.lines.reduce((sum, line) => sum + line.quantity, 0),
    [cart.lines],
  );
  const selectedTable = useMemo(
    () => floors.flatMap((floor) => floor.tables ?? []).find((table) => table.id === cart.tableId),
    [floors, cart.tableId],
  );
  const subtotalMinor = totals?.subtotalMinor ?? 0;
  const totalMinor = totals?.totalMinor ?? 0;
  const discountInvalid = cart.charges.orderDiscountMinor > subtotalMinor;

  const changeQuantity = useCallback(
    (key: string, next: number) => cart.changeQuantity(key, next),
    [cart],
  );
  const removeLine = useCallback((key: string) => cart.removeLine(key), [cart]);
  const setLineDiscount = useCallback(
    (key: string, discountMinor: number) => {
      const line = cart.lines.find((entry) => entry.key === key);
      if (!line) return;
      // cartStore has no dedicated discount action; replacing the line keeps
      // the existing persisted shape and the existing order contract intact.
      cart.removeLine(key);
      cart.addLine({ ...line, discountMinor: Math.max(0, Math.floor(discountMinor)) });
    },
    [cart],
  );

  const chargeFields: Array<{ key: ChargeAmountKey; label: string; icon: typeof Banknote }> = [
    { key: "orderDiscountMinor", label: t("pos.cart.discount"), icon: Banknote },
    { key: "serviceChargeMinor", label: t("pos.cart.serviceCharge"), icon: ClipboardList },
    { key: "deliveryChargeMinor", label: t("pos.cart.deliveryCharge"), icon: Truck },
  ];

  const clearDescription = t("pos.cart.clearConfirm", {
    defaultValue: "This also deletes the linked held draft, if one is active.",
  });

  return (
    <>
      <aside aria-label={t("pos.cart.title")} className={cn("card flex min-h-0 min-w-0 flex-col", className)}>
        <header className="panel-header shrink-0 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] bg-accent text-primary">
              <ShoppingBag size={16} aria-hidden />
            </span>
            <h2 className="section-title shrink-0 text-xs">{t("pos.cart.title")}</h2>
            {activeDraftLabel && (
              <span className="min-w-0 truncate text-caption font-semibold text-primary">
                {activeDraftLabel}
              </span>
            )}
          </div>
          <span className="status-badge status-info tabular-nums">{itemCount}</span>
        </header>

        <div
          className="order-1 min-h-[5rem] flex-1 space-y-1.5 overflow-y-auto bg-background p-2"
          role="region"
          aria-label={t("pos.cart.title")}
          tabIndex={0}
        >
          {cart.lines.length === 0 ? (
            <div className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-dashed border-line bg-card p-4 text-center text-muted">
              <span className="grid size-9 place-items-center rounded-[var(--radius-md)] bg-accent text-primary">
                <ShoppingBag size={18} aria-hidden />
              </span>
              <p className="text-sm font-semibold">{t("pos.cart.empty")}</p>
            </div>
          ) : (
            cart.lines.map((line) => (
              <PosCartLine
                key={line.key}
                line={line}
                locale={locale}
                largeControls={largeControls}
                onQuantity={changeQuantity}
                onRemove={removeLine}
                onDiscount={setLineDiscount}
              />
            ))
          )}
        </div>

        <div className="order-3 min-h-0 max-h-[46%] shrink-0 overflow-y-auto border-t border-line bg-card">
          <div className="space-y-2 p-2 pb-1.5">
            <label className="block">
              <span className="field-label flex items-center gap-1.5">{t("pos.cart.notes")}</span>
              <textarea
                className="control-input h-auto resize-none py-2"
                value={cart.notes}
                maxLength={1000}
                onChange={(event) => cart.setNotes(event.target.value)}
                placeholder={t("pos.cart.specialInstructions")}
                aria-label={t("pos.cart.notes")}
                rows={1}
              />
            </label>

            <div className="grid grid-cols-3 gap-1">
              {chargeFields.map(({ key, label, icon: Icon }) => (
                <label
                  key={key}
                  className="space-y-1 rounded-[var(--radius-md)] border border-line bg-surface p-1.5 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40"
                >
                  <span className="flex items-center gap-1 truncate text-caption font-semibold text-muted">
                    <Icon size={12} aria-hidden /> <span className="truncate">{label}</span>
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={minorToRupeeInput(cart.charges[key])}
                    onChange={(event) => cart.setCharge(key, parseRupeesToMinor(event.target.value))}
                    aria-label={label}
                    aria-invalid={key === "orderDiscountMinor" && discountInvalid}
                    aria-describedby={key === "orderDiscountMinor" && discountInvalid ? "pos-discount-error" : undefined}
                    className="h-11 w-full bg-transparent text-right text-xs font-semibold tabular-nums text-foreground outline-none"
                  />
                </label>
              ))}
            </div>
            {discountInvalid && (
              <p id="pos-discount-error" className="text-caption font-medium text-danger" role="alert">
                {t("pos.cart.discountExceedsSubtotal", {
                  max: minorToRupeeInput(subtotalMinor),
                  defaultValue: "Discount cannot exceed the subtotal ({max}).",
                })}
              </p>
            )}

            <div className="pos-total-panel space-y-1 p-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted">{t("pos.cart.subtotal")}</span>
                <span className="font-semibold tabular-nums">{formatMinor(subtotalMinor, locale)}</span>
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
              <div className="mt-1 flex items-end justify-between gap-2 border-t border-line pt-1.5">
                <span className="text-xs font-semibold">{t("pos.cart.grandTotal")}</span>
                <strong className="metric-value mt-0 text-base" aria-live="polite">
                  {formatMinor(totalMinor, locale)}
                </strong>
              </div>
            </div>
          </div>

          <div className="sticky bottom-0 z-10 space-y-1.5 border-t border-line bg-card p-2 pt-1.5">
            {onRecordPayment && (
              <PosCheckoutPanel
                locale={locale}
                totalMinor={totalMinor}
                order={order}
                paymentRecorded={paymentRecorded}
                paying={paying}
                error={paymentError}
                method={paymentMethod}
                onMethodChange={onPaymentMethodChange ?? (() => undefined)}
                onPay={onRecordPayment}
                onRetry={onRetryPayment ?? (() => undefined)}
              />
            )}
            <button
              type="button"
              data-pos-pay="true"
              disabled={cart.lines.length === 0 || placing || discountInvalid}
              onClick={onPlaceOrder}
              className={cn(
                "btn-primary w-full min-h-11 justify-between px-4 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                largeControls && "min-h-12 text-sm",
              )}
            >
              {placing ? t("common.states.loading") : t("pos.cart.placeOrder")}
              {!placing && totals && <span className="tabular-nums">{formatMinor(totals.totalMinor, locale)}</span>}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className="btn-secondary min-h-11 flex-1 px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                disabled={cart.lines.length === 0 || placing}
                onClick={onHold}
                aria-label={t("pos.cart.hold")}
              >
                {t("pos.cart.save", { defaultValue: "Save order" })}
              </button>
              <button
                type="button"
                className="btn-secondary min-h-11 flex-1 px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                disabled={cart.lines.length === 0 || placing}
                onClick={onSaveAndPrint}
                aria-label={t("pos.cart.saveAndPrint", { defaultValue: "Save and print" })}
              >
                <Printer size={largeControls ? 18 : 14} aria-hidden />
                {t("pos.cart.saveAndPrint", { defaultValue: "Save & print" })}
              </button>
            </div>
            <button
              type="button"
              className="btn-ghost min-h-11 w-full px-3 text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              disabled={(cart.lines.length === 0 && !cart.notes) || placing}
              onClick={() => setConfirmClear(true)}
            >
              <RotateCcw size={16} aria-hidden /> {t("pos.cart.clear")}
            </button>
            <PosPrintActions
              lines={cart.lines}
              locale={locale}
              orderNumber={orderNumber}
              orderType={cart.orderType}
              ticket={lastTicket}
              tableName={selectedTable ? `Table ${selectedTable.number}` : undefined}
              billReady={billReady}
              onPrintBill={onPrintBill}
              printer={printer}
              printerMessage={printerMessage}
              onPrintKot={onPrintKot}
              largeControls={largeControls}
              receiptFormat={receiptFormat}
              onReceiptFormatChange={onReceiptFormatChange}
              compact
            />
          </div>
        </div>
      </aside>

      <ConfirmationDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        onConfirm={() => {
          onClear();
          setConfirmClear(false);
        }}
        title={`${t("pos.cart.clear")}?`}
        description={clearDescription}
        recordName={activeDraftLabel ?? t("pos.cart.title")}
        recordId={activeDraftLabel ? "active-draft" : "current-cart"}
        module={t("pos.cart.title")}
        level="warning"
        confirmLabel={t("pos.cart.clear")}
        cancelLabel={t("common.actions.cancel")}
        closeLabel={t("common.actions.close")}
      />
    </>
  );
}
