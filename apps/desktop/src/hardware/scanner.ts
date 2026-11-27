import { resolveLocale, translate, type Locale } from "@restaurant-pos/shared";
import type { ScannerConfigInput, ScannerReportInput } from "../shared/contract";
import { makeStatus } from "./types";

const IGNORED_KEYS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "CapsLock",
  "Tab",
  "Backspace",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Escape",
  "F1",
  "F2",
  "F3",
  "F4",
  "F5",
  "F6",
  "F7",
  "F8",
  "F9",
  "F10",
  "F11",
  "F12"
]);

/** Keyboard-wedge barcode adapter: observes rapid keystrokes terminated by Enter. */
export class KeyboardWedgeScannerAdapter {
  private config: ScannerConfigInput = {
    enabled: false,
    minLength: 3,
    maxLength: 128,
    interKeyDelayMs: 200
  };
  private buffer = "";
  private lastKeyAt = 0;
  private locale: Locale;

  constructor(locale: Locale = "en") {
    this.locale = resolveLocale(locale);
  }

  setLocale(locale: Locale): void {
    this.locale = resolveLocale(locale);
  }

  configure(config: ScannerConfigInput): void {
    this.config = { ...config };
    this.buffer = "";
    this.lastKeyAt = 0;
  }

  getConfig(): ScannerConfigInput {
    return { ...this.config };
  }

  status() {
    return makeStatus(
      "scanner",
      "scanner",
      this.config.enabled ? "ready" : "unavailable",
      this.config.enabled ? undefined : translate(this.locale, "hardware.status.scannerDisabled"),
      { mode: "keyboard-wedge" }
    );
  }

  handleKey(key: string, now = Date.now()): ScannerReportInput | null {
    if (!this.config.enabled) return null;

    if (key === "Enter") {
      const code = this.buffer;
      this.buffer = "";
      this.lastKeyAt = 0;
      if (code.length < this.config.minLength || code.length > this.config.maxLength) return null;
      return { code, source: "keyboard-wedge", at: new Date(now).toISOString() };
    }

    if (IGNORED_KEYS.has(key) || key.length !== 1) {
      this.buffer = "";
      this.lastKeyAt = 0;
      return null;
    }

    if (this.lastKeyAt && now - this.lastKeyAt > this.config.interKeyDelayMs) this.buffer = "";
    if (this.buffer.length >= this.config.maxLength) this.buffer = "";
    this.buffer += key;
    this.lastKeyAt = now;
    return null;
  }
}

/** Placeholder for native HID/USB scanners until a platform adapter is supplied. */
export class HidScannerStub {
  private locale: Locale;

  constructor(locale: Locale = "en") {
    this.locale = resolveLocale(locale);
  }

  setLocale(locale: Locale): void {
    this.locale = resolveLocale(locale);
  }

  status() {
    return makeStatus(
      "scanner-hid",
      "scanner",
      "unavailable",
      translate(this.locale, "hardware.status.hidScannerUnavailable"),
      { mode: "hid" }
    );
  }
}
