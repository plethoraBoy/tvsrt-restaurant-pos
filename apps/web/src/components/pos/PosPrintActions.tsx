"use client";

import { brandConfig } from "@restaurant-pos/brand";
import { localizedItemName, type PosCartLine } from "@restaurant-pos/pos-core";
import { ArrowUpRight, ChevronDown, HardDrive, Printer, ReceiptText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { usePermissions } from "@/hooks/usePermissions";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { PrinterStatus } from "@/lib/pos/hardware";
import {
  enqueuePrintJob,
  getPrintJobSnapshot,
  markPrintJobFailed,
  retryPrintJob,
  subscribePrintJobs,
  updatePrintJob,
  type PrintJob,
  type PrintJobStatus,
} from "@/lib/pos/printQueue";

const EMPTY_PRINT_JOBS: readonly PrintJob[] = [];

export interface KitchenTicketInput {
  lines: PosCartLine[];
  locale: string;
  orderNumber?: string;
  tableName?: string;
  orderType?: string;
  issuedAt?: Date;
}

/**
 * Plain-text kitchen order ticket (KOT). Kitchen tickets intentionally carry
 * preparation information only — prices and payment state are never printed
 * on a kitchen ticket.
 */
export function buildKitchenTicketText({
  lines,
  locale,
  orderNumber,
  tableName,
  orderType,
  issuedAt = new Date(),
}: KitchenTicketInput): string {
  const rows = [
    brandConfig.restaurantName,
    "KITCHEN ORDER TICKET (KOT)",
    "=========================",
    `Order: ${orderNumber ?? "NOT PLACED"}`,
    `Type: ${orderType ?? "Counter"}`,
  ];
  if (tableName) rows.push(`Table: ${tableName}`);
  rows.push(`Time: ${issuedAt.toLocaleString(locale)}`, "-------------------------");
  for (const line of lines) {
    rows.push(`${line.quantity} x ${localizedItemName(line, locale)}`);
    if (line.variantName) rows.push(`  Variant: ${line.variantName}`);
    if (line.addonNames.length > 0) rows.push(`  Add-ons: ${line.addonNames.join(", ")}`);
    if (line.notes) rows.push(`  Note: ${line.notes}`);
  }
  rows.push("-------------------------", `Items: ${lines.reduce((sum, line) => sum + line.quantity, 0)}`);
  return rows.join("\n");
}

/** Opens a print-only document. Text is assigned via textContent, never HTML. */
export function printTextDocument(
  title: string,
  body: string,
  paper: "58mm" | "80mm" = "80mm",
): boolean {
  if (typeof window === "undefined") return false;
  // `noopener` makes window.open return null, which would leave an empty tab.
  // Open with a handle, detach the opener, then write a static shell and set
  // the ticket text via textContent (never as HTML).
  const win = window.open("", "_blank", "width=420,height=680");
  if (!win) return false;
  try {
    win.opener = null;
  } catch {
    // Best effort; the document content remains fully controlled below.
  }
  win.document.open();
  win.document.write(
    '<!DOCTYPE html><html><head><meta charset="utf-8"><title></title>' +
      `<style>@page{size:${paper} auto;margin:4mm}body{margin:0;font:12px/1.4 monospace;color:#000;background:#fff}` +
      "pre{white-space:pre-wrap;word-break:break-word;margin:0}</style></head><body><pre></pre></body></html>",
  );
  win.document.close();
  win.document.title = title;
  const target = win.document.querySelector("pre");
  if (target) target.textContent = body;
  win.focus();
  win.print();
  return true;
}

export interface PrintableTicket {
  lines: PosCartLine[];
  orderNumber?: string;
  tableName?: string;
  orderType?: string;
}

export interface PosPrintActionsProps {
  lines: PosCartLine[];
  locale: string;
  orderNumber?: string;
  tableName?: string;
  orderType?: string;
  /** Last placed order, so a KOT can still be printed after the cart clears. */
  ticket?: PrintableTicket;
  onPrintBill: () => void;
  billReady?: boolean;
  /** Real desktop printer status; `unavailable` never claims a printer is online. */
  printer?: PrinterStatus;
  printerMessage?: string;
  /** Native bridge handler; omitted only in tests or browser-only fallback. */
  onPrintKot?: () => void | Promise<void>;
  largeControls?: boolean;
  /** Dense variant for the always-visible cart action bar. */
  compact?: boolean;
  /** Selected receipt paper format; the terminal fetches it from the invoice API. */
  receiptFormat?: "58mm" | "80mm" | "A4";
  onReceiptFormatChange?: (format: "58mm" | "80mm" | "A4") => void;
}

export default function PosPrintActions({
  lines,
  locale,
  orderNumber,
  tableName,
  orderType,
  ticket,
  onPrintBill,
  billReady = false,
  printer = "unavailable",
  printerMessage,
  onPrintKot,
  largeControls = false,
  compact = false,
  receiptFormat = "80mm",
  onReceiptFormatChange,
}: PosPrintActionsProps) {
  const t = useTranslations();
  const { can } = usePermissions();
  const printLabel = t("common.actions.print", { defaultValue: "Print" });
  const kotLabel = t("pos.print.kot", { defaultValue: "Print kitchen ticket" });
  const billLabel = t("pos.print.receipt", { defaultValue: "Print customer receipt" });
  const source: PrintableTicket =
    lines.length > 0 ? { lines, orderNumber, tableName, orderType } : (ticket ?? { lines: [] });

  const printJobs = useSyncExternalStore(
    subscribePrintJobs,
    getPrintJobSnapshot,
    () => EMPTY_PRINT_JOBS,
  );

  const printKot = () => {
    if (onPrintKot) {
      // The owning terminal enqueues the job around its native bridge call.
      void onPrintKot();
      return;
    }
    const title = `KOT ${source.orderNumber ?? "draft"}`;
    const text = buildKitchenTicketText({ ...source, locale });
    const job = enqueuePrintJob({
      type: "KOT",
      payload: {
        title,
        text,
        locale,
        orderNumber: source.orderNumber,
        tableName: source.tableName,
        orderType: source.orderType,
      },
    });
    if (printTextDocument(title, text)) {
      void updatePrintJob(job.id, { status: "printed" });
    } else {
      markPrintJobFailed(job.id, new Error("Browser print dialog unavailable"));
    }
  };

  const reprintJob = (job: PrintJob) => {
    const updated = retryPrintJob(job.id);
    if (!updated) return;
    if (job.payload.text && job.type === "KOT") {
      if (printTextDocument(job.payload.title ?? `KOT ${job.payload.orderNumber ?? "draft"}`, job.payload.text)) {
        void updatePrintJob(job.id, { status: "printed" });
      } else {
        markPrintJobFailed(job.id, new Error("Browser print dialog unavailable"));
      }
      return;
    }
    // Receipt text is authoritative on the server; the parent fetches it again.
    onPrintBill();
  };

  const statusLabel =
    printer === "online"
      ? t("pos.print.status.online", { defaultValue: "Online" })
      : printer === "offline"
        ? t("pos.print.status.offline", { defaultValue: "Offline" })
        : t("pos.print.status.unavailable", { defaultValue: "Not detected" });
  const statusClass =
    printer === "online"
      ? "status-badge status-success"
      : printer === "offline"
        ? "status-badge status-danger"
        : "status-badge border border-line bg-surface text-muted";
  const recentJobs = printJobs.slice(-5);
  const jobStatusLabel = (status: PrintJobStatus) =>
    status === "printed"
      ? t("pos.print.job.printed", { defaultValue: "Printed" })
      : status === "failed"
        ? t("pos.print.job.failed", { defaultValue: "Failed" })
        : status === "printing"
          ? t("pos.print.job.printing", { defaultValue: "Printing" })
          : t("pos.print.job.pending", { defaultValue: "Pending" });

  return (
    <details
      open
      data-testid="pos-print-submenu"
      data-printer-status={printer}
      className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface"
    >
      <summary
        className={cn(
          "flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden",
          largeControls ? "text-sm" : "text-xs",
          compact && "px-2 py-1.5",
        )}
      >
        <span className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
          <Printer size={largeControls ? 18 : 14} aria-hidden className="shrink-0" />
          <span className="truncate">{t("pos.print.title", { defaultValue: "Printing and billing" })}</span>
          <ChevronDown size={14} aria-hidden className="shrink-0 text-muted" />
        </span>
        <span className={statusClass} data-pos-printer-status={printer}>
          {statusLabel}
        </span>
      </summary>
      <div className={cn("space-y-2 border-t border-line p-3", compact && "space-y-1.5 p-2")}>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={cn(
              "btn-secondary flex-1 justify-center gap-1.5 px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
              largeControls ? "h-12 text-sm" : "h-9 text-xs",
              compact && "h-8",
            )}
            disabled={source.lines.length === 0}
            onClick={printKot}
            aria-label={`${kotLabel} (KOT)`}
            title={kotLabel}
          >
            <Printer size={largeControls ? 18 : 14} aria-hidden />
            {`${printLabel} KOT`}
          </button>
          <button
            type="button"
            className={cn(
              "btn-secondary flex-1 justify-center gap-1.5 px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
              largeControls ? "h-12 text-sm" : "h-9 text-xs",
              compact && "h-8",
            )}
            disabled={!billReady}
            onClick={onPrintBill}
            aria-label={`${printLabel} receipt`}
            title={billReady ? billLabel : t("pos.print.invoicePending", { defaultValue: "Record payment to enable the customer receipt" })}
          >
            <ReceiptText size={largeControls ? 18 : 14} aria-hidden />
            {`${printLabel} receipt`}
          </button>
        </div>
        <label className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted">
          <span>{t("pos.print.format", { defaultValue: "Receipt format" })}</span>
          <select
            value={receiptFormat}
            onChange={(event) =>
              onReceiptFormatChange?.(event.target.value as "58mm" | "80mm" | "A4")
            }
            aria-label={t("pos.print.format", { defaultValue: "Receipt format" })}
            className="control-input h-9 min-w-28 px-2 text-caption"
          >
            <option value="58mm">58mm thermal</option>
            <option value="80mm">80mm thermal</option>
            <option value="A4">A4</option>
          </select>
        </label>
        {!compact && (
          <p className="text-caption text-muted">
            {billReady
              ? t("pos.print.invoiceReady", {
                  order: orderNumber ?? "—",
                  defaultValue: "Invoice ready for order {order}",
                })
              : t("pos.print.invoicePending", {
                  defaultValue: "Record payment to enable the customer receipt",
                })}
          </p>
        )}
        {compact && printerMessage && (
          <p className="truncate text-micro text-muted">{printerMessage}</p>
        )}
        {!compact && printerMessage && <p className="text-caption text-muted">{printerMessage}</p>}
        {recentJobs.length > 0 && (
          <div
            data-testid="pos-print-jobs"
            className="space-y-1.5 border-t border-line pt-2"
            aria-label={t("pos.print.jobs", { defaultValue: "Durable print queue" })}
          >
            <p className="eyebrow">{t("pos.print.jobs", { defaultValue: "Durable print queue" })}</p>
            {recentJobs.map((job) => (
              <div
                key={job.id}
                data-testid="print-job"
                data-job-type={job.type}
                data-job-status={job.status}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-surface px-2 py-1.5 text-micro"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="font-semibold text-foreground">{job.type}</span>
                  <span className="text-muted">
                    {jobStatusLabel(job.status)}
                    {job.reprintedAt !== undefined
                      ? ` · ${t("pos.print.reprinted", { defaultValue: "reprinted" })}`
                      : ""}
                  </span>
                </span>
                {(job.status === "failed" || job.status === "printed") && (
                  <button
                    type="button"
                    className="btn-secondary h-7 px-2 text-micro"
                    aria-label={`${job.status === "printed" ? t("pos.print.reprint", { defaultValue: "Reprint" }) : t("pos.print.retry", { defaultValue: "Retry" })} ${job.type}`}
                    onClick={() => reprintJob(job)}
                  >
                    {job.status === "printed"
                      ? t("pos.print.reprint", { defaultValue: "Reprint" })
                      : t("pos.print.retry", { defaultValue: "Retry" })}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {(can("payments.view") || can("settings.manage")) && (
          <nav
            aria-label={t("pos.print.title", { defaultValue: "Printing and billing" })}
            className={cn(
              "grid grid-cols-1 gap-1.5 border-t border-line pt-2 sm:grid-cols-2",
              compact && "flex flex-wrap gap-1.5 pt-1.5",
            )}
          >
            {can("payments.view") && (
              <Link
                href="/invoices"
                className={cn(
                  "flex min-w-0 items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-medium text-muted outline-none transition-colors hover:bg-surface hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30",
                  compact && "flex-1 px-1.5 py-1 text-micro",
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <ReceiptText size={14} aria-hidden className="shrink-0" />
                  <span className="truncate">
                    {t("pos.print.billing", { defaultValue: "Billing and receipts" })}
                  </span>
                </span>
                <ArrowUpRight size={14} aria-hidden className="shrink-0" />
              </Link>
            )}
            {can("settings.manage") && (
              <Link
                href="/enterprise/device-management"
                className={cn(
                  "flex min-w-0 items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-medium text-muted outline-none transition-colors hover:bg-surface hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30",
                  compact && "flex-1 px-1.5 py-1 text-micro",
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <HardDrive size={14} aria-hidden className="shrink-0" />
                  <span className="truncate">
                    {t("pos.print.devices", { defaultValue: "Printer devices" })}
                  </span>
                </span>
                <ArrowUpRight size={14} aria-hidden className="shrink-0" />
              </Link>
            )}
          </nav>
        )}
      </div>
    </details>
  );
}
