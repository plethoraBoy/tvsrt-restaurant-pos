import { invoiceFileBase } from "./forms";

/** Safe download name for an invoice document. */
export function invoiceFileName(invoiceNumber: string, extension: "pdf" | "txt"): string {
  return `${invoiceFileBase(invoiceNumber)}.${extension}`;
}

/** Only allow http(s) links returned by the share endpoint to be opened. */
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
