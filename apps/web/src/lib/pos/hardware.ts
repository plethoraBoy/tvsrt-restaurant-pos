import { brandConfig } from "@restaurant-pos/brand";
import { lineTotalMinor, localizedItemName, parseRupeesToMinor, type PosCartLine } from "@restaurant-pos/pos-core";

/**
 * Narrow structural view of the desktop hardware bridge. The web app must not
 * import desktop internals; only this preload-exposed surface is supported.
 */
export type HardwareState = "ready" | "unavailable" | "simulated" | "error";
export type PrinterConnection = "native" | "network" | "usb" | "bluetooth";
export type ReceiptWidth = "58mm" | "80mm";

export interface HardwareComponentStatusView {
  id: string;
  kind: "receipt-printer" | "kitchen-printer" | "scanner" | "cash-drawer" | "customer-display";
  state: HardwareState;
  message?: string;
  lastCheckedAt: string;
}

export interface HardwareStatusView {
  overall: HardwareState;
  components: HardwareComponentStatusView[];
}

export interface NativeReceiptLine {
  label: string;
  quantity?: number;
  amountMinor?: number;
}

export interface NativeReceiptRequest {
  orderId: string;
  orderNumber: string;
  width: ReceiptWidth;
  connection: PrinterConnection;
  address?: string;
  locale: "en" | "ta";
  lines: NativeReceiptLine[];
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  footer?: string;
  copies: number;
}

export interface NativeKitchenTicketRequest {
  orderId: string;
  orderNumber: string;
  station: "MAIN" | "GRILL" | "BAKERY" | "BEVERAGES" | "DESSERTS";
  width: ReceiptWidth;
  connection: PrinterConnection;
  address?: string;
  locale: "en" | "ta";
  items: NativeReceiptLine[];
  notes?: string;
}

export interface PosHardwareBridge {
  getStatus: () => Promise<HardwareStatusView>;
  onStatus: (listener: (status: HardwareStatusView) => void) => (() => void) | void;
  printReceipt: (request: NativeReceiptRequest) => Promise<HardwareStatusView>;
  printKitchenTicket: (request: NativeKitchenTicketRequest) => Promise<HardwareStatusView>;
}

interface PosDesktopWindow extends Window {
  posDesktop?: { hardware?: Partial<PosHardwareBridge> };
}

/** Returns the bridge only when every POS hardware method used here is present. */
export function getPosHardwareBridge(): PosHardwareBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as PosDesktopWindow).posDesktop?.hardware;
  if (
    !bridge ||
    typeof bridge.getStatus !== "function" ||
    typeof bridge.onStatus !== "function" ||
    typeof bridge.printReceipt !== "function" ||
    typeof bridge.printKitchenTicket !== "function"
  ) {
    return null;
  }
  return bridge as PosHardwareBridge;
}

export type PrinterStatus = "online" | "offline" | "unavailable";

/** Online means a real component reported `ready`; every other state is offline. */
export function resolvePrinterStatus(status: HardwareStatusView | null): PrinterStatus {
  if (!status) return "unavailable";
  const printers = status.components.filter(
    (component) => component.kind === "receipt-printer" || component.kind === "kitchen-printer",
  );
  const observed = printers.length > 0 ? printers : status.components;
  return observed.some((component) => component.state === "ready") ? "online" : "offline";
}

export function printerStatusMessage(status: HardwareStatusView | null): string | undefined {
  if (!status) return undefined;
  const printer = status.components.find(
    (component) => component.kind === "receipt-printer" || component.kind === "kitchen-printer",
  );
  return printer?.message ?? status.components.find((component) => component.message)?.message;
}

function toBridgeLocale(locale: string): "en" | "ta" {
  return locale.startsWith("ta") ? "ta" : "en";
}

function toMinor(value: string | number | undefined): number {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && value.trim()) return parseRupeesToMinor(value);
  return 0;
}

export interface NativeReceiptSource {
  locale: string;
  orderId: string;
  orderNumber: string;
  lines: PosCartLine[];
  subtotal?: string;
  tax?: string;
  total?: string;
}

/** Builds the native print payload from the placed order and its kept ticket. */
export function buildNativeReceiptRequest(source: NativeReceiptSource): NativeReceiptRequest {
  const lineItems = source.lines.map((line) => ({
    label: localizedItemName(line, source.locale),
    quantity: line.quantity,
    amountMinor: lineTotalMinor(line),
  }));
  const lineSubtotal = lineItems.reduce((sum, line) => sum + (line.amountMinor ?? 0), 0);
  return {
    orderId: source.orderId,
    orderNumber: source.orderNumber,
    width: "80mm",
    connection: "native",
    locale: toBridgeLocale(source.locale),
    lines: lineItems,
    subtotalMinor: toMinor(source.subtotal) || lineSubtotal,
    taxMinor: toMinor(source.tax),
    totalMinor: toMinor(source.total) || lineSubtotal,
    footer: `Thank you for dining with ${brandConfig.restaurantName}`,
    copies: 1,
  };
}

export interface NativeTicketSource {
  locale: string;
  orderId?: string;
  orderNumber?: string;
  lines: PosCartLine[];
}

export function buildNativeKitchenTicketRequest(source: NativeTicketSource): NativeKitchenTicketRequest {
  return {
    orderId: source.orderId ?? "draft",
    orderNumber: source.orderNumber ?? "DRAFT",
    station: "MAIN",
    width: "80mm",
    connection: "native",
    locale: toBridgeLocale(source.locale),
    items: source.lines.map((line) => ({
      label: `${line.quantity} x ${localizedItemName(line, source.locale)}`,
    })),
    notes: source.lines
      .map((line) => (line.notes ? `${localizedItemName(line, source.locale)}: ${line.notes}` : ""))
      .filter(Boolean)
      .join("; ") || undefined,
  };
}
