"use client";

import { formatMinor, minorToRupeeInput, parseRupeesToMinor } from "@restaurant-pos/pos-core";
import { Banknote, CreditCard, RotateCcw, Smartphone, Split } from "lucide-react";
import { Numpad } from "@restaurant-pos/ui";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  calculateChangeMinor,
  POS_PAYMENT_METHODS,
  type PosPaymentMethod,
} from "@/lib/pos/checkout";

export interface CheckoutOrder {
  id: string;
  orderNumber?: string;
  total?: string;
}

export interface PosCheckoutPanelProps {
  locale: string;
  totalMinor: number;
  order: CheckoutOrder | null;
  paymentRecorded: boolean;
  paying: boolean;
  error: string | null;
  method: PosPaymentMethod;
  onMethodChange: (method: PosPaymentMethod) => void;
  onPay: (method: PosPaymentMethod, amountMinor: number) => void;
  onRetry: () => void;
  className?: string;
}

const METHOD_ICONS = { CASH: Banknote, CARD: CreditCard, UPI: Smartphone } as const;
const METHOD_LABELS = {
  CASH: "Cash",
  CARD: "Card",
  UPI: "UPI",
} as const;

/** Compact checkout: method, cash tender/change and the existing payment API. */
export default function PosCheckoutPanel({
  locale,
  totalMinor,
  order,
  paymentRecorded,
  paying,
  error,
  method,
  onMethodChange,
  onPay,
  onRetry,
  className,
}: PosCheckoutPanelProps) {
  const t = useTranslations();
  const [tender, setTender] = useState("");

  const tenderMinor = parseRupeesToMinor(tender);
  const changeMinor = useMemo(
    () => calculateChangeMinor(totalMinor, tenderMinor),
    [totalMinor, tenderMinor],
  );
  const shortTender = method === "CASH" && tenderMinor < totalMinor;
  const canPay = Boolean(order) && !paymentRecorded && !paying && !shortTender;

  return (
    <section
      aria-label={t("pos.checkout.title", { defaultValue: "Checkout" })}
      className={cn("space-y-2 rounded-[var(--radius-md)] border border-line bg-surface p-2", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-caption font-semibold uppercase tracking-wide text-muted">
          {t("pos.checkout.title", { defaultValue: "Checkout" })}
        </h3>
        <span className="text-xs font-semibold tabular-nums text-foreground" aria-live="polite">
          {formatMinor(totalMinor, locale)}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={t("pos.checkout.methodLabel", { defaultValue: "Payment method" })}>
        {POS_PAYMENT_METHODS.map((candidate) => {
          const Icon = METHOD_ICONS[candidate];
          const label = t(`pos.checkout.method.${candidate.toLowerCase()}`, {
            defaultValue: METHOD_LABELS[candidate],
          });
          const selected = method === candidate;
          return (
            <button
              key={candidate}
              type="button"
              aria-pressed={selected}
              onClick={() => onMethodChange(candidate)}
              className={cn(
                "flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-sm)] border px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                selected
                  ? "border-primary bg-accent text-primary"
                  : "border-line bg-card text-muted hover:text-foreground",
              )}
            >
              <Icon size={16} aria-hidden />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {method === "CASH" && (
        <div className="space-y-1">
          <label className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-card px-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40">
            <span className="shrink-0 text-caption font-semibold text-muted">
              {t("pos.checkout.tender", { defaultValue: "Cash tender" })}
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={tender}
              onChange={(event) => setTender(event.target.value)}
              aria-label={t("pos.checkout.tender", { defaultValue: "Cash tender" })}
              className="h-11 min-w-0 flex-1 bg-transparent text-right text-sm font-semibold tabular-nums text-foreground outline-none"
            />
          </label>
          <p className="flex items-center justify-between gap-2 text-caption" aria-live="polite">
            <span className="text-muted">{t("pos.checkout.change", { defaultValue: "Change" })}</span>
            <strong className="tabular-nums text-foreground">{formatMinor(changeMinor, locale)}</strong>
          </p>
          {shortTender && (
            <p className="text-caption font-medium text-danger" role="alert">
              {t("pos.checkout.shortTender", { defaultValue: "Tender is less than the total" })}
            </p>
          )}
          <Numpad
            value={tender}
            onChange={setTender}
            label={t("pos.checkout.tender", { defaultValue: "Cash tender" })}
            quickValues={[
              { label: t("pos.checkout.exact", { defaultValue: "Exact" }), value: minorToRupeeInput(totalMinor) },
              ...[100, 200, 500, 1000]
                .filter((rupees) => rupees * 100 >= totalMinor)
                .slice(0, 3)
                .map((rupees) => ({ label: `₹${rupees}`, value: String(rupees) })),
            ]}
          />
          {changeMinor > 0 ? (
            <p className="text-micro text-muted">
              {t("pos.checkout.changeHint", {
                defaultValue: "Return the change shown above to the customer.",
              })}
            </p>
          ) : null}
        </div>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-danger bg-danger-bg px-2 py-1.5 text-caption text-danger" role="alert">
          <span className="min-w-0 flex-1">{error}</span>
          <button
            type="button"
            onClick={onRetry}
            disabled={paying}
            className="btn-secondary h-11 px-2 text-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <RotateCcw size={14} aria-hidden />
            {t("common.actions.retry", { defaultValue: "Retry" })}
          </button>
        </div>
      )}

      <button
        type="button"
        disabled={!canPay}
        onClick={() => onPay(method, method === "CASH" ? tenderMinor : totalMinor)}
        data-pos-record-payment
        className={cn(
          "btn-secondary flex min-h-11 w-full items-center justify-center gap-2 px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        )}
      >
        {paying
          ? t("common.states.loading", { defaultValue: "Saving" })
          : paymentRecorded
            ? t("pos.checkout.paid", { defaultValue: "Payment recorded" })
            : t("pos.checkout.recordPayment", {
                method: METHOD_LABELS[method],
                defaultValue: "Record {method} payment",
              })}
      </button>

      {!order && (
        <p className="text-micro text-muted">
          {t("pos.checkout.awaitingOrder", { defaultValue: "Place the order to enable payment." })}
        </p>
      )}

      {order && (
        <Link
          href={`/tables?order=${encodeURIComponent(order.id)}&split=1`}
          className="flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-sm)] px-1 text-caption text-muted outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <Split size={14} aria-hidden />
            <span className="truncate">
              {t("pos.checkout.split", { defaultValue: "Split bill in Tables" })}
            </span>
          </span>
          <span className="tabular-nums">{order.orderNumber ?? ""}</span>
        </Link>
      )}
      <p className="sr-only">
        {t("pos.checkout.amountMinor", {
          amount: minorToRupeeInput(totalMinor),
          defaultValue: "Total {amount}",
        })}
      </p>
    </section>
  );
}
