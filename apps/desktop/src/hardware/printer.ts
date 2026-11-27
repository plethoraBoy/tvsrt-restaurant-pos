import { brandConfig } from "@restaurant-pos/brand";
import { formatMoneyMinor } from "@restaurant-pos/business-logic";
import { RECEIPT_WIDTHS, resolveLocale, translate, type Locale } from "@restaurant-pos/shared";
import type { KitchenTicketInput, ReceiptInput } from "../shared/contract";
import type { BrowserWindowConstructor } from "../types/electron";
import { aggregateStatus, makeStatus, type HardwareOperationResult } from "./types";

type Connection = ReceiptInput["connection"];

/** Canonical restaurant name from the shared brand config. */
const DEFAULT_RESTAURANT_NAME = brandConfig.restaurantName;

/** Optional branding keeps existing IPC payloads valid (all new fields optional). */
type BrandedReceiptInput = Omit<ReceiptInput, "locale"> & {
  locale?: Locale;
  restaurantName?: string;
};
type BrandedKitchenTicketInput = KitchenTicketInput & { restaurantName?: string };

function resolveRestaurantName(request: { restaurantName?: string }): string {
  const name = request.restaurantName?.trim();
  return name && name.length > 0 ? name : DEFAULT_RESTAURANT_NAME;
}

export interface PrintJob {
  text: string;
  html: string;
  width: "58mm" | "80mm";
  copies: number;
  deviceName?: string;
}

/** Electron measures page size and margins in microns (1mm = 1000µm). */
const RECEIPT_PAGE_HEIGHT_MICRONS = 200_000;
const RECEIPT_MARGIN_MICRONS = 2_000;

export function thermalPageSize(width: "58mm" | "80mm"): { width: number; height: number } {
  return {
    width: width === "58mm" ? 58_000 : 80_000,
    height: RECEIPT_PAGE_HEIGHT_MICRONS
  };
}

/** Explicit Chromium print settings for silent thermal output. */
export function thermalPrintOptions(job: PrintJob): Record<string, unknown> {
  return {
    silent: true,
    printBackground: false,
    copies: Math.max(1, Math.min(2, Math.trunc(job.copies) || 1)),
    pageSize: thermalPageSize(job.width),
    margins: {
      marginType: "custom",
      top: RECEIPT_MARGIN_MICRONS,
      bottom: RECEIPT_MARGIN_MICRONS,
      left: RECEIPT_MARGIN_MICRONS,
      right: RECEIPT_MARGIN_MICRONS
    },
    ...(job.deviceName ? { deviceName: job.deviceName } : {})
  };
}

export interface PrinterTransport {
  readonly kind: Connection;
  print(job: PrintJob, locale?: Locale): Promise<{ ok: boolean; message?: string }>;
  componentState(): "ready" | "simulated" | "unavailable";
}

export class ReceiptFormatter {
  private readonly width: number;
  private locale: Locale;

  constructor(width: "58mm" | "80mm", locale: Locale = "en") {
    this.width = width === "58mm" ? RECEIPT_WIDTHS.mm58 : RECEIPT_WIDTHS.mm80;
    this.locale = resolveLocale(locale);
  }

  setLocale(locale: Locale): void {
    this.locale = resolveLocale(locale);
  }

  center(value: string): string {
    const text = value.slice(0, this.width);
    const padding = Math.max(0, Math.floor((this.width - text.length) / 2));
    return `${" ".repeat(padding)}${text}`;
  }

  line(label: string, amount?: string): string {
    if (!amount) return label.slice(0, this.width);
    const amountText = amount.slice(0, Math.max(1, this.width - 2));
    const labelText = label.slice(0, Math.max(1, this.width - amountText.length - 1));
    return `${labelText.padEnd(this.width - amountText.length, " ")}${amountText.padStart(amountText.length, " ")}`;
  }

  divider(): string {
    return "-".repeat(this.width);
  }

  money(minor: number, locale: ReceiptInput["locale"]): string {
    return formatMoneyMinor(minor, { locale: locale === "ta" ? "ta-IN" : "en-IN", currency: "INR" });
  }

  formatReceipt(input: BrandedReceiptInput): string {
    const locale = resolveLocale(input.locale ?? this.locale);
    const rows: string[] = [
      this.center(resolveRestaurantName(input)),
      this.divider(),
      this.line(translate(locale, "hardware.receipt.order", { number: input.orderNumber })),
      this.divider()
    ];
    for (const line of input.lines) {
      const label = line.quantity ? `${line.quantity}x ${line.label}` : line.label;
      rows.push(this.line(label, line.amountMinor === undefined ? undefined : this.money(line.amountMinor, locale)));
    }
    rows.push(this.divider());
    rows.push(this.line(translate(locale, "hardware.receipt.subtotal"), this.money(input.subtotalMinor, locale)));
    rows.push(this.line(translate(locale, "hardware.receipt.tax"), this.money(input.taxMinor, locale)));
    rows.push(this.line(translate(locale, "hardware.receipt.total"), this.money(input.totalMinor, locale)));
    if (input.footer) rows.push(this.center(input.footer));
    rows.push("");
    return rows.join("\n");
  }

  formatKitchenTicket(input: BrandedKitchenTicketInput): string {
    const locale = resolveLocale(input.locale ?? this.locale);
    const rows: string[] = [
      this.center(resolveRestaurantName(input)),
      this.center(translate(locale, "hardware.kitchen.title")),
      this.line(translate(locale, "hardware.receipt.order", { number: input.orderNumber })),
      this.line(translate(locale, "hardware.kitchen.station", { station: input.station })),
      this.divider()
    ];
    for (const item of input.items) {
      rows.push(this.line(item.quantity ? `${item.quantity}x ${item.label}` : item.label));
    }
    if (input.notes) rows.push(this.divider(), this.line(input.notes));
    rows.push("");
    return rows.join("\n");
  }
}

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character);
}

function printDocument(text: string, width: "58mm" | "80mm"): string {
  const pageSize = thermalPageSize(width);
  // CSS page size matches the explicit webContents.print pageSize; margins are
  // applied natively rather than relying on Chromium defaults.
  return `<!doctype html><html><head><meta charset="utf-8" /><style>@page{size:${pageSize.width / 1000}mm ${pageSize.height / 1000}mm;margin:0}body{font-family:monospace;font-size:10px;margin:0;padding:0;white-space:pre-wrap}pre{margin:0;break-inside:avoid}</style></head><body><pre>${escapeHtml(text)}</pre></body></html>`;
}

class NativeElectronTransport implements PrinterTransport {
  readonly kind: Connection = "native";

  constructor(private readonly browserWindow: BrowserWindowConstructor) {}

  componentState(): "ready" | "simulated" | "unavailable" {
    return "ready";
  }

  async print(job: PrintJob, locale: Locale = "en"): Promise<{ ok: boolean; message?: string }> {
    return await new Promise((resolve) => {
      let settled = false;
      const window = new this.browserWindow({
        show: false,
        width: 420,
        height: 640,
        webPreferences: {
          offscreen: true,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true
        }
      });

      const finish = (ok: boolean, message?: string): void => {
        if (settled) return;
        settled = true;
        if (!window.isDestroyed()) window.destroy();
        resolve({ ok, ...(message ? { message } : {}) });
      };

      const timeout = setTimeout(() => finish(false, translate(locale, "desktop.printer.nativeTimedOut")), 15_000);
      const clear = (): void => clearTimeout(timeout);

      window.once("did-finish-load", () => {
        try {
          window.webContents.print(
            thermalPrintOptions(job),
            (success) => {
              clear();
              finish(success, success ? undefined : translate(locale, "desktop.printer.nativeDialogFailed"));
            }
          );
        } catch (error) {
          clear();
          finish(false, translate(locale, "desktop.printer.nativeFailed"));
        }
      });

      void window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(job.html)}`).catch((error: unknown) => {
        clear();
        finish(false, translate(locale, "desktop.printer.renderFailed"));
      });
    });
  }
}

class StubPrinterTransport implements PrinterTransport {
  constructor(
    readonly kind: Connection,
    private readonly writer?: (job: PrintJob) => Promise<void>
  ) {}

  componentState(): "ready" | "simulated" | "unavailable" {
    return this.writer ? "ready" : "simulated";
  }

  async print(job: PrintJob, locale: Locale = "en"): Promise<{ ok: boolean; message?: string }> {
    if (!this.writer) {
      // A deterministic stub cannot produce a physical receipt. Report an
      // honest failure so callers can fall back to the documented web print
      // path instead of showing a receipt as printed.
      return { ok: false, message: translate(locale, "desktop.printer.failed", { connection: this.kind }) };
    }
    try {
      await this.writer(job);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: translate(locale, "desktop.printer.failed", { connection: this.kind })
      };
    }
  }
}

/** Printer facade: native Electron printing plus deterministic USB/Bluetooth/network stubs. */
export class PrinterManager {
  private readonly formatter: ReceiptFormatter;
  private locale: Locale;

  constructor(
    private readonly browserWindow: BrowserWindowConstructor,
    private readonly options: { width: "58mm" | "80mm" },
    locale: Locale = "en"
  ) {
    this.locale = resolveLocale(locale);
    this.formatter = new ReceiptFormatter(options.width, this.locale);
  }

  setLocale(locale: Locale): void {
    this.locale = resolveLocale(locale);
    this.formatter.setLocale(this.locale);
  }

  private transport(kind: Connection, locale: Locale = this.locale): PrinterTransport {
    if (kind === "native") return new NativeElectronTransport(this.browserWindow);
    return new StubPrinterTransport(kind);
  }

  private statusFor(
    kind: Connection,
    id: string,
    component: "receipt-printer" | "kitchen-printer",
    locale: Locale = this.locale
  ) {
    return makeStatus(
      id,
      component,
      this.transport(kind, locale).componentState(),
      kind === "native" ? undefined : translate(locale, "desktop.printer.stubStatus", { connection: kind }),
      { width: this.options.width, connection: kind }
    );
  }

  getStatus() {
    const connections: Connection[] = ["native", "usb", "bluetooth", "network"];
    return aggregateStatus(
      connections.flatMap((connection) => [
        this.statusFor(connection, `receipt-printer-${connection}`, "receipt-printer"),
        this.statusFor(connection, `kitchen-printer-${connection}`, "kitchen-printer")
      ])
    );
  }

  async printReceipt(input: ReceiptInput & { restaurantName?: string }): Promise<HardwareOperationResult> {
    const locale = resolveLocale(input.locale ?? this.locale);
    try {
      const text = this.formatter.formatReceipt(input);
      const result = await this.transport(input.connection, locale).print({
        text,
        html: printDocument(text, input.width),
        width: input.width,
        copies: input.copies ?? 1,
        ...(input.address ? { deviceName: input.address } : {})
      }, locale);
      return {
        ok: result.ok,
        status: aggregateStatus([this.statusFor(input.connection, "receipt-printer", "receipt-printer", locale)]),
        ...(result.message ? { detail: result.message } : { detail: text })
      };
    } catch (error) {
      const message = translate(locale, "desktop.printer.receiptFailed");
      return {
        ok: false,
        status: aggregateStatus([makeStatus("receipt-printer", "receipt-printer", "error", message)]),
        detail: message
      };
    }
  }

  async printKitchenTicket(input: BrandedKitchenTicketInput): Promise<HardwareOperationResult> {
    const locale = resolveLocale(input.locale ?? this.locale);
    try {
      const text = this.formatter.formatKitchenTicket(input);
      const result = await this.transport(input.connection, locale).print({
        text,
        html: printDocument(text, input.width),
        width: input.width,
        copies: 1,
        ...(input.address ? { deviceName: input.address } : {})
      }, locale);
      return {
        ok: result.ok,
        status: aggregateStatus([this.statusFor(input.connection, "kitchen-printer", "kitchen-printer", locale)]),
        ...(result.message ? { detail: result.message } : { detail: text })
      };
    } catch (error) {
      const message = translate(locale, "desktop.printer.kitchenFailed");
      return {
        ok: false,
        status: aggregateStatus([makeStatus("kitchen-printer", "kitchen-printer", "error", message)]),
        detail: message
      };
    }
  }
}
